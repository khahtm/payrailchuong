/**
 * SQLite ledger — per-batch / per-line status machine, reconciled against on-chain
 * events. Money columns are stored as TEXT (decimal string of base units) so bigint
 * precision is never lost to JS number coercion.
 */
import { DatabaseSync } from "node:sqlite";
import type { Batch, PayoutLine, BatchStatus, LineStatus } from "@payrail/shared";

export class Ledger {
  private db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode = WAL");
    this.init();
  }

  private init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS batches (
        id TEXT PRIMARY KEY,
        payer TEXT NOT NULL,
        currency TEXT NOT NULL DEFAULT 'USDC',
        total_amount TEXT NOT NULL,
        fee_amount TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        funded_tx_hash TEXT
      );
      CREATE TABLE IF NOT EXISTS lines (
        id TEXT PRIMARY KEY,
        batch_id TEXT NOT NULL,
        recipient_ref TEXT NOT NULL,
        dest_chain TEXT NOT NULL,
        amount TEXT NOT NULL,
        recipient_address TEXT,
        status TEXT NOT NULL,
        bridge_stage TEXT,
        dest_tx_hash TEXT,
        claim_voucher_id TEXT,
        claim_tx_hash TEXT,
        offramp_ref TEXT,
        FOREIGN KEY (batch_id) REFERENCES batches(id)
      );
      CREATE INDEX IF NOT EXISTS idx_lines_batch ON lines(batch_id);
    `);
    // Idempotent migrations for ledgers created before later columns existed.
    this.ensureColumn("lines", "bridge_stage", "TEXT");
    this.ensureColumn("lines", "dest_tx_hash", "TEXT");
  }

  private ensureColumn(table: string, column: string, type: string) {
    const cols = this.db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === column)) {
      this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    }
  }

  insertBatch(b: Batch) {
    this.db
      .prepare(
        `INSERT INTO batches (id, payer, currency, total_amount, fee_amount, status, created_at, funded_tx_hash)
         VALUES (@id, @payer, @currency, @total_amount, @fee_amount, @status, @created_at, @funded_tx_hash)`,
      )
      .run({
        id: b.id,
        payer: b.payer,
        currency: b.currency,
        total_amount: b.totalAmount.toString(),
        fee_amount: b.feeAmount.toString(),
        status: b.status,
        created_at: b.createdAt,
        funded_tx_hash: b.fundedTxHash ?? null,
      });
  }

  insertLine(l: PayoutLine) {
    this.db
      .prepare(
        `INSERT INTO lines (id, batch_id, recipient_ref, dest_chain, amount, recipient_address, status, claim_voucher_id, claim_tx_hash, offramp_ref)
         VALUES (@id, @batch_id, @recipient_ref, @dest_chain, @amount, @recipient_address, @status, @claim_voucher_id, @claim_tx_hash, @offramp_ref)`,
      )
      .run({
        id: l.id,
        batch_id: l.batchId,
        recipient_ref: l.recipientRef,
        dest_chain: l.destChain,
        amount: l.amount.toString(),
        recipient_address: l.recipientAddress ?? null,
        status: l.status,
        claim_voucher_id: l.claimVoucherId ?? null,
        claim_tx_hash: l.claimTxHash ?? null,
        offramp_ref: l.offrampRef ?? null,
      });
  }

  setLineBridge(id: string, stage: string, destTxHash?: string) {
    this.db
      .prepare(`UPDATE lines SET bridge_stage = ?, dest_tx_hash = COALESCE(?, dest_tx_hash) WHERE id = ?`)
      .run(stage, destTxHash ?? null, id);
  }

  setLineRecipient(id: string, address: string) {
    this.db.prepare(`UPDATE lines SET recipient_address = ? WHERE id = ?`).run(address, id);
  }

  setLineOfframp(id: string, ref: string) {
    this.db.prepare(`UPDATE lines SET offramp_ref = ? WHERE id = ?`).run(ref, id);
  }

  setBatchStatus(id: string, status: BatchStatus, fundedTxHash?: string) {
    this.db
      .prepare(`UPDATE batches SET status = ?, funded_tx_hash = COALESCE(?, funded_tx_hash) WHERE id = ?`)
      .run(status, fundedTxHash ?? null, id);
  }

  setLineStatus(id: string, status: LineStatus, fields: Partial<Pick<PayoutLine, "claimTxHash" | "recipientAddress" | "claimVoucherId">> = {}) {
    this.db
      .prepare(
        `UPDATE lines SET status = ?,
           claim_tx_hash = COALESCE(?, claim_tx_hash),
           recipient_address = COALESCE(?, recipient_address),
           claim_voucher_id = COALESCE(?, claim_voucher_id)
         WHERE id = ?`,
      )
      .run(status, fields.claimTxHash ?? null, fields.recipientAddress ?? null, fields.claimVoucherId ?? null, id);
  }

  getBatch(id: string): Batch | undefined {
    const r = this.db.prepare(`SELECT * FROM batches WHERE id = ?`).get(id) as any;
    return r ? rowToBatch(r) : undefined;
  }

  getLine(id: string): PayoutLine | undefined {
    const r = this.db.prepare(`SELECT * FROM lines WHERE id = ?`).get(id) as any;
    return r ? rowToLine(r) : undefined;
  }

  getLinesByBatch(batchId: string): PayoutLine[] {
    const rows = this.db.prepare(`SELECT * FROM lines WHERE batch_id = ?`).all(batchId) as any[];
    return rows.map(rowToLine);
  }

  listBatches(): Batch[] {
    const rows = this.db.prepare(`SELECT * FROM batches ORDER BY created_at DESC`).all() as any[];
    return rows.map(rowToBatch);
  }

  close() {
    this.db.close();
  }
}

function rowToBatch(r: any): Batch {
  return {
    id: r.id,
    payer: r.payer,
    currency: r.currency,
    totalAmount: BigInt(r.total_amount),
    feeAmount: BigInt(r.fee_amount),
    status: r.status,
    createdAt: r.created_at,
    fundedTxHash: r.funded_tx_hash ?? undefined,
  };
}

function rowToLine(r: any): PayoutLine {
  return {
    id: r.id,
    batchId: r.batch_id,
    recipientRef: r.recipient_ref,
    destChain: r.dest_chain,
    amount: BigInt(r.amount),
    recipientAddress: r.recipient_address ?? undefined,
    status: r.status,
    bridgeStage: r.bridge_stage ?? undefined,
    destTxHash: r.dest_tx_hash ?? undefined,
    claimVoucherId: r.claim_voucher_id ?? undefined,
    claimTxHash: r.claim_tx_hash ?? undefined,
    offrampRef: r.offramp_ref ?? undefined,
  };
}

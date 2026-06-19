/**
 * Batch service — create/validate batches, screen recipients, fund the vault once,
 * and drive ledger status transitions. All money math is base-unit exact (bigint).
 */
import { randomUUID } from "node:crypto";
import type { Address, Hex } from "viem";
import {
  parseUsdc,
  sumUsdc,
  toBytes32Id,
  resolveChain,
  type Batch,
  type PayoutLine,
  type CreateBatchInput,
} from "@payrail/shared";
import { Ledger } from "../db/ledger.js";
import { screenRecipient } from "./sanctions-screen-stub.js";
import { kybCheckPayer } from "./compliance-kyb-kyc-stub.js";
import { fundBatch as chainFundBatch } from "../chain/vault-client.js";

export class BatchService {
  constructor(private ledger: Ledger) {}

  /** Validate input, screen recipients, compute totals/fee, persist as a draft batch. */
  create(input: CreateBatchInput): { batch: Batch; lines: PayoutLine[] } {
    if (!input.lines.length) throw new Error("Batch has no lines");

    // KYB boundary stub (always passes in v1).
    if (kybCheckPayer(input.payer).status === "fail") throw new Error("Payer KYB check failed");

    const feeBps = input.feeBps ?? 0;
    const batchId = randomUUID();
    const now = Date.now();

    const lines: PayoutLine[] = input.lines.map((l) => {
      resolveChain(l.destChain); // throws on unknown chain
      const screen = screenRecipient(l.recipientRef, l.recipientAddress);
      if (!screen.ok) throw new Error(`Recipient screening failed for ${l.recipientRef}: ${screen.reason}`);
      const amount = parseUsdc(l.amount);
      if (amount <= 0n) throw new Error(`Line amount must be > 0 for ${l.recipientRef}`);
      return {
        id: randomUUID(),
        batchId,
        recipientRef: l.recipientRef,
        destChain: l.destChain,
        amount,
        recipientAddress: l.recipientAddress,
        status: "pending",
      };
    });

    const subtotal = sumUsdc(lines.map((l) => l.amount));
    const feeAmount = (subtotal * BigInt(feeBps)) / 10_000n;

    const batch: Batch = {
      id: batchId,
      payer: input.payer,
      currency: "USDC",
      totalAmount: subtotal,
      feeAmount,
      status: "draft",
      createdAt: now,
    };

    this.ledger.insertBatch(batch);
    for (const line of lines) this.ledger.insertLine(line);
    return { batch, lines };
  }

  /** Fund the vault once for the whole batch; mark lines as routing. */
  async fund(batchId: string, vault: Address): Promise<Hex> {
    const batch = this.ledger.getBatch(batchId);
    if (!batch) throw new Error(`Unknown batch ${batchId}`);
    if (batch.status !== "draft") throw new Error(`Batch ${batchId} already ${batch.status} — cannot fund again`);
    const lines = this.ledger.getLinesByBatch(batchId);
    if (!lines.length) throw new Error(`Batch ${batchId} has no lines`);

    this.ledger.setBatchStatus(batchId, "funding");
    const lineIds = lines.map((l) => toBytes32Id(l.id));
    const amounts = lines.map((l) => l.amount);
    let txHash: Hex;
    try {
      txHash = await chainFundBatch(vault, toBytes32Id(batchId), lineIds, amounts);
    } catch (err) {
      this.ledger.setBatchStatus(batchId, "draft"); // restore so a transient failure can retry
      throw err;
    }

    this.ledger.setBatchStatus(batchId, "funded", txHash);
    for (const line of lines) this.ledger.setLineStatus(line.id, "routing");
    return txHash;
  }
}

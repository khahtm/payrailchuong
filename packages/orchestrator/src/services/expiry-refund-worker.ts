/**
 * Expiry -> refund worker (M7) — scans the ledger for batches past their claim window
 * with still-unclaimed lines and refunds them to the payer on-chain (PRD §8 refundExpired,
 * §10 M7). The contract enforces the real expiry; this worker just drives eligible calls
 * and projects the result onto the ledger (status -> expired-refunded).
 */
import type { Address } from "viem";
import { toBytes32Id } from "@payrail/shared";
import { Ledger } from "../db/ledger.js";
import { refundExpired } from "../chain/vault-client.js";
import { CLAIM_EXPIRY_DAYS } from "../config.js";

// Lines in these states are already terminal or claimed — never refundable.
const NON_REFUNDABLE = new Set(["claimed", "settled", "expired-refunded", "failed"]);

export interface ExpiryRefundReport {
  refundedLines: number;
  batchesProcessed: number;
  txHashes: string[];
}

export async function runExpiryRefund(
  ledger: Ledger,
  vault: Address,
  opts: { now?: number; expiryMs?: number } = {},
): Promise<ExpiryRefundReport> {
  const now = opts.now ?? Date.now();
  const expiryMs = opts.expiryMs ?? CLAIM_EXPIRY_DAYS * 24 * 60 * 60 * 1000;
  const report: ExpiryRefundReport = { refundedLines: 0, batchesProcessed: 0, txHashes: [] };

  for (const batch of ledger.listBatches()) {
    if (now <= batch.createdAt + expiryMs) continue; // not expired yet
    const unclaimed = ledger.getLinesByBatch(batch.id).filter((l) => !NON_REFUNDABLE.has(l.status));
    if (unclaimed.length === 0) continue;

    report.batchesProcessed++;
    try {
      const tx = await refundExpired(
        vault,
        toBytes32Id(batch.id),
        unclaimed.map((l) => toBytes32Id(l.id)),
      );
      for (const line of unclaimed) ledger.setLineStatus(line.id, "expired-refunded");
      report.refundedLines += unclaimed.length;
      report.txHashes.push(tx);
    } catch (err) {
      // e.g. contract NotExpiredYet (chain clock behind wall clock) — leave for next run.
      console.warn(`refundExpired skipped for batch ${batch.id}: ${String(err)}`);
    }
  }
  return report;
}

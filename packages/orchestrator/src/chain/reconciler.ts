/**
 * Reconciler — proves the SQLite ledger matches on-chain truth to the base unit.
 * For each line: compares ledger status against chain `claimed` + residual `lineAmount`,
 * and checks that total claimed (chain) equals total settled/claimed (ledger).
 */
import type { Address } from "viem";
import { toBytes32Id } from "@payrail/shared";
import { Ledger } from "../db/ledger.js";
import { readClaimed, readLineAmount } from "./vault-client.js";

export interface LineRecon {
  lineId: string;
  ledgerStatus: string;
  chainClaimed: boolean;
  chainResidual: bigint; // lineAmount still escrowed (0 once released/refunded)
  amount: bigint;
  ok: boolean;
}

export interface ReconReport {
  ok: boolean;
  batchId: string;
  totalClaimedChain: bigint;
  totalClaimedLedger: bigint;
  lines: LineRecon[];
}

const TERMINAL_PAID = new Set(["claimed", "settled"]);

export async function reconcileBatch(ledger: Ledger, vault: Address, batchId: string): Promise<ReconReport> {
  const lines = ledger.getLinesByBatch(batchId);
  const perLine: LineRecon[] = [];
  let totalClaimedChain = 0n;
  let totalClaimedLedger = 0n;

  for (const line of lines) {
    const bytes32 = toBytes32Id(line.id);
    const chainClaimed = await readClaimed(vault, bytes32);
    const chainResidual = await readLineAmount(vault, bytes32);
    const ledgerPaid = TERMINAL_PAID.has(line.status);

    if (chainClaimed) totalClaimedChain += line.amount;
    if (ledgerPaid) totalClaimedLedger += line.amount;

    // A paid line must be claimed on-chain with zero residual; an unpaid line must not be.
    const ok =
      ledgerPaid === chainClaimed &&
      (chainClaimed ? chainResidual === 0n : chainResidual === line.amount);

    perLine.push({
      lineId: line.id,
      ledgerStatus: line.status,
      chainClaimed,
      chainResidual,
      amount: line.amount,
      ok,
    });
  }

  return {
    ok: perLine.every((l) => l.ok) && totalClaimedChain === totalClaimedLedger,
    batchId,
    totalClaimedChain,
    totalClaimedLedger,
    lines: perLine,
  };
}

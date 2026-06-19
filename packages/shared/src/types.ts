/** Domain types for batches, payout lines, and the ledger state machine (PRD §6). */

export type LineStatus =
  | "pending" // created, not yet funded
  | "routing" // batch funded; awaiting claim (same-chain) or bridge (cross-chain)
  | "claimable" // voucher issued, link live
  | "claimed" // recipient claimed (same-chain release or bridge initiated)
  | "settled" // confirmed final on destination
  | "failed"
  | "expired-refunded";

export type BatchStatus = "draft" | "funding" | "funded" | "completed" | "failed";

/** CCTP V2 burn-and-mint stages (Bridge Kit `.on()` events), projected onto a line. */
export type BridgeStage = "approving" | "burning" | "attesting" | "minting" | "minted";

export interface Batch {
  id: string; // application id (uuid-style); hashed to bytes32 for chain
  payer: `0x${string}`;
  currency: "USDC";
  totalAmount: bigint; // base units, sum of line amounts
  feeAmount: bigint; // base units
  status: BatchStatus;
  createdAt: number; // epoch ms
  fundedTxHash?: `0x${string}`;
}

export interface PayoutLine {
  id: string; // application id; hashed to bytes32 for chain (lineId)
  batchId: string;
  recipientRef: string; // email/phone/wallet — how payer addresses the recipient
  destChain: string; // "arc" | "base-sepolia" | ...
  amount: bigint; // base units
  recipientAddress?: `0x${string}`; // resolved at claim if non-crypto
  status: LineStatus;
  bridgeStage?: BridgeStage; // cross-chain only: live CCTP progress
  destTxHash?: `0x${string}`; // mint tx on destination (cross-chain)
  claimVoucherId?: string;
  claimTxHash?: `0x${string}`;
  offrampRef?: string;
}

/** Input shape for creating a batch (amounts as human strings, parsed to base units). */
export interface CreateBatchInput {
  payer: `0x${string}`;
  feeBps?: number; // fee in basis points, default 0
  lines: Array<{
    recipientRef: string;
    destChain: string;
    amount: string; // human USDC, e.g. "25.00"
    recipientAddress?: `0x${string}`;
  }>;
}

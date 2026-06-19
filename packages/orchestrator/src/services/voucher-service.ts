/**
 * Voucher service — issues server-signed EIP-712 claim vouchers + claim links.
 * Deadlines are derived deterministically from the batch so a voucher can be
 * re-derived without extra storage (PRD §6).
 */
import { randomUUID } from "node:crypto";
import type { Address, Hex } from "viem";
import {
  toBytes32Id,
  signClaimVoucher,
  buildClaimLink,
  resolveChain,
  type ClaimVoucher,
  type PayoutLine,
  type Batch,
} from "@payrail/shared";
import { SIGNER_PRIVATE_KEY, CHAIN_ID, CLAIM_LINK_BASE_URL, CLAIM_EXPIRY_DAYS } from "../config.js";

export interface IssuedVoucher {
  voucherId: string;
  voucher: ClaimVoucher;
  signature: Hex;
  link: string;
}

/** Deadline = batch creation + expiry window, in unix seconds (deterministic). */
export function deadlineForBatch(batch: Batch): bigint {
  const ms = batch.createdAt + CLAIM_EXPIRY_DAYS * 24 * 60 * 60 * 1000;
  return BigInt(Math.floor(ms / 1000));
}

export async function issueVoucher(
  batch: Batch,
  line: PayoutLine,
  vault: Address,
): Promise<IssuedVoucher> {
  if (!line.recipientAddress) {
    throw new Error(`Line ${line.id} has no recipient address (resolve before issuing voucher)`);
  }
  const destDomain = BigInt(resolveChain(line.destChain).cctpDomain);
  const voucher: ClaimVoucher = {
    lineId: toBytes32Id(line.id),
    recipient: line.recipientAddress,
    amount: line.amount,
    destDomain,
    deadline: deadlineForBatch(batch),
  };
  const signature = await signClaimVoucher(voucher, SIGNER_PRIVATE_KEY, vault, CHAIN_ID);
  const link = buildClaimLink(CLAIM_LINK_BASE_URL, voucher, signature);
  return { voucherId: randomUUID(), voucher, signature, link };
}

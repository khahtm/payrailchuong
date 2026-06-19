/**
 * EIP-712 ClaimVoucher (PRD §6) — server-signed, embedded in the claim link.
 * The voucher bounds amount + recipient + deadline per line; the on-chain
 * PayoutVault.claim() re-verifies this exact struct against `signer`.
 *
 * Field order + types here MUST match PayoutVault.sol's typehash exactly.
 */

import {
  keccak256,
  stringToHex,
  type Address,
  type Hex,
  type TypedDataDomain,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { recoverTypedDataAddress } from "viem";
import { ARC_CHAIN_ID } from "./chains.js";

export interface ClaimVoucher {
  lineId: Hex; // bytes32
  recipient: Address;
  amount: bigint; // base units
  destDomain: bigint; // CCTP domain; 0 = same-chain Arc
  deadline: bigint; // unix seconds
}

export const CLAIM_VOUCHER_TYPES = {
  ClaimVoucher: [
    { name: "lineId", type: "bytes32" },
    { name: "recipient", type: "address" },
    { name: "amount", type: "uint256" },
    { name: "destDomain", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
} as const;

export function buildDomain(
  verifyingContract: Address,
  chainId: number = ARC_CHAIN_ID,
): TypedDataDomain {
  return {
    name: "PayRail",
    version: "1",
    chainId,
    verifyingContract,
  };
}

/** Deterministically hash an application string id (uuid) to a bytes32 chain id. */
export function toBytes32Id(applicationId: string): Hex {
  return keccak256(stringToHex(applicationId));
}

/** Sign a voucher with the server signer key. */
export async function signClaimVoucher(
  voucher: ClaimVoucher,
  signerPrivateKey: Hex,
  verifyingContract: Address,
  chainId: number = ARC_CHAIN_ID,
): Promise<Hex> {
  const account = privateKeyToAccount(signerPrivateKey);
  return account.signTypedData({
    domain: buildDomain(verifyingContract, chainId),
    types: CLAIM_VOUCHER_TYPES,
    primaryType: "ClaimVoucher",
    message: voucher,
  });
}

/** Recover the signer address from a voucher + signature (off-chain mirror of the contract check). */
export async function recoverVoucherSigner(
  voucher: ClaimVoucher,
  signature: Hex,
  verifyingContract: Address,
  chainId: number = ARC_CHAIN_ID,
): Promise<Address> {
  return recoverTypedDataAddress({
    domain: buildDomain(verifyingContract, chainId),
    types: CLAIM_VOUCHER_TYPES,
    primaryType: "ClaimVoucher",
    message: voucher,
    signature,
  });
}

/** Build the recipient claim link carrying the voucher + signature. */
export function buildClaimLink(
  baseUrl: string,
  voucher: ClaimVoucher,
  signature: Hex,
): string {
  const params: Array<[string, string]> = [
    ["lineId", voucher.lineId],
    ["recipient", voucher.recipient],
    ["amount", voucher.amount.toString()],
    ["destDomain", voucher.destDomain.toString()],
    ["deadline", voucher.deadline.toString()],
    ["sig", signature],
  ];
  const query = params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  return `${baseUrl}?${query}`;
}

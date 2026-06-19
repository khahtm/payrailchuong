/**
 * viem-backed client for PayoutVault: funding (treasury), gasless claim submission
 * (relayer sponsors gas), on-chain reads, and event reads for reconciliation.
 */
import {
  createPublicClient,
  createWalletClient,
  http,
  getContract,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import type { ClaimVoucher } from "@payrail/shared";
import { payoutVaultAbi } from "./payout-vault-abi.js";
import {
  arcChain,
  RPC_URL,
  TREASURY_PRIVATE_KEY,
  RELAYER_PRIVATE_KEY,
} from "../config.js";

export const publicClient = createPublicClient({ chain: arcChain, transport: http(RPC_URL) });

export const treasuryAccount = privateKeyToAccount(TREASURY_PRIVATE_KEY);
export const relayerAccount = privateKeyToAccount(RELAYER_PRIVATE_KEY);

export const treasuryWallet = createWalletClient({
  account: treasuryAccount,
  chain: arcChain,
  transport: http(RPC_URL),
});

export const relayerWallet = createWalletClient({
  account: relayerAccount,
  chain: arcChain,
  transport: http(RPC_URL),
});

export function vaultContract(address: Address) {
  return getContract({ address, abi: payoutVaultAbi, client: { public: publicClient } });
}

/** Payer funds a batch in one tx; sum(amounts) sent as native value. Returns tx hash. */
export async function fundBatch(
  vault: Address,
  batchId: Hex,
  lineIds: Hex[],
  amounts: bigint[],
): Promise<Hex> {
  const total = amounts.reduce((a, b) => a + b, 0n);
  const hash = await treasuryWallet.writeContract({
    address: vault,
    abi: payoutVaultAbi,
    functionName: "fundBatch",
    args: [batchId, lineIds, amounts],
    value: total,
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

/** Relayer submits a claim on the recipient's behalf (gasless for the recipient). */
export async function submitClaim(vault: Address, voucher: ClaimVoucher, sig: Hex): Promise<Hex> {
  const hash = await relayerWallet.writeContract({
    address: vault,
    abi: payoutVaultAbi,
    functionName: "claim",
    args: [voucher, sig],
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

/** Relayer triggers refund of expired unclaimed lines back to the payer. */
export async function refundExpired(vault: Address, batchId: Hex, lineIds: Hex[]): Promise<Hex> {
  const hash = await relayerWallet.writeContract({
    address: vault,
    abi: payoutVaultAbi,
    functionName: "refundExpired",
    args: [batchId, lineIds],
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

export async function readLineAmount(vault: Address, lineId: Hex): Promise<bigint> {
  return publicClient.readContract({ address: vault, abi: payoutVaultAbi, functionName: "lineAmount", args: [lineId] });
}

export async function readClaimed(vault: Address, lineId: Hex): Promise<boolean> {
  return publicClient.readContract({ address: vault, abi: payoutVaultAbi, functionName: "claimed", args: [lineId] });
}

export async function getNativeBalance(address: Address): Promise<bigint> {
  return publicClient.getBalance({ address });
}

/** Relayer sends native USDC to an address (used by the mock bridge to simulate a mint). */
export async function relayerSendNative(to: Address, amount: bigint): Promise<Hex> {
  const hash = await relayerWallet.sendTransaction({ to, value: amount });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

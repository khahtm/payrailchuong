/**
 * M0 smoke test — connects to the configured RPC (real Arc or local anvil), prints
 * chain id + native USDC balance of the treasury, and reads USDC decimals().
 * Done criterion: `pnpm smoke` prints chain id + balance.
 */
import { erc20Abi, formatUnits } from "viem";
import { publicClient, treasuryAccount, getNativeBalance } from "./chain/vault-client.js";
import { RPC_URL, USDC_NATIVE_ADDRESS, CHAIN_ID } from "./config.js";
import { USDC_DECIMALS } from "@payrail/shared";

async function main() {
  console.log(`PayRail smoke — RPC ${RPC_URL}`);
  try {
    const chainId = await publicClient.getChainId();
    console.log(`  chain id        : ${chainId} (expected ${CHAIN_ID})`);

    const balance = await getNativeBalance(treasuryAccount.address);
    console.log(`  treasury        : ${treasuryAccount.address}`);

    let decimals = USDC_DECIMALS;
    try {
      decimals = await publicClient.readContract({
        address: USDC_NATIVE_ADDRESS,
        abi: erc20Abi,
        functionName: "decimals",
      });
      console.log(`  USDC decimals() : ${decimals} (from ${USDC_NATIVE_ADDRESS})`);
    } catch {
      console.log(`  USDC decimals() : ${decimals} (fallback; no ERC-20 at ${USDC_NATIVE_ADDRESS})`);
    }

    console.log(`  native balance  : ${formatUnits(balance, decimals)} USDC (${balance} base units)`);
    console.log("smoke OK");
  } catch (err) {
    console.error("smoke FAILED — is the RPC reachable? Start anvil with: pnpm anvil");
    console.error(String(err));
    process.exit(1);
  }
}

main();

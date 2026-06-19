/**
 * Demo seed (M2) — drives a 5-recipient all-Arc batch end-to-end against the
 * configured chain (local anvil by default): create -> fund once -> issue vouchers
 * -> gasless claim each -> reconcile ledger vs chain. Prints a live progress table.
 *
 * Prereqs: anvil running (`pnpm anvil`), PayoutVault deployed, PAYOUT_VAULT_ADDRESS set
 * in .env (see README). Scales to ~20 recipients / 2 chains in M3.
 */
import type { Address } from "viem";
import { formatUsdc } from "@payrail/shared";
import {
  Ledger,
  BatchService,
  ClaimService,
  reconcileBatch,
  config,
  getNativeBalance,
  treasuryAccount,
} from "@payrail/orchestrator/lib";

// anvil accounts [3..7] act as recipients in the local demo.
const RECIPIENTS: Address[] = [
  "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
  "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65",
  "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc",
  "0x976EA74026E726554dB657fA54763abd0C3a0aa9",
  "0x14dC79964da2C08b23698B3D3cc7Ca32193d9955",
];

async function main() {
  const vault = config.VAULT_ADDRESS as Address;
  if (!vault) throw new Error("PAYOUT_VAULT_ADDRESS not set — deploy the vault and update .env first");

  const ledger = new Ledger(config.LEDGER_DB_PATH);
  const batchSvc = new BatchService(ledger);
  const claimSvc = new ClaimService(ledger);

  console.log(`\nPayRail demo — vault ${vault} on chain ${config.CHAIN_ID}\n`);

  const { batch, lines } = batchSvc.create({
    payer: treasuryAccount.address,
    lines: RECIPIENTS.map((addr, i) => ({
      recipientRef: `seller${i + 1}@example.com`,
      destChain: "arc",
      amount: `${(i + 1) * 10}.00`,
      recipientAddress: addr,
    })),
  });

  console.log(`Batch ${batch.id} — ${lines.length} lines, total ${formatUsdc(batch.totalAmount)} USDC`);

  console.log("\nFunding batch once on Arc...");
  const fundTx = await batchSvc.fund(batch.id, vault);
  console.log(`  funded: ${fundTx}`);

  console.log("\nIssuing vouchers + gasless claims:");
  for (const line of ledger.getLinesByBatch(batch.id)) {
    const issued = await claimSvc.makeClaimable(batch, line, vault);
    const before = await getNativeBalance(line.recipientAddress as Address);
    const tx = await claimSvc.executeClaim(line.id, issued.voucher, issued.signature, vault);
    const after = await getNativeBalance(line.recipientAddress as Address);
    console.log(
      `  ${line.recipientRef.padEnd(22)} ${formatUsdc(line.amount).padStart(6)} USDC  ` +
        `+${formatUsdc(after - before)}  claim ${tx.slice(0, 10)}…`,
    );
  }

  const recon = await reconcileBatch(ledger, vault, batch.id);
  console.log(`\nReconcile: ${recon.ok ? "OK" : "MISMATCH"} — chain ${formatUsdc(recon.totalClaimedChain)} USDC vs ledger ${formatUsdc(recon.totalClaimedLedger)} USDC`);
  ledger.close();
  if (!recon.ok) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

/** Runnable entry for the expiry->refund worker (one pass). Schedule via cron in prod. */
import type { Address } from "viem";
import { Ledger } from "./db/ledger.js";
import { runExpiryRefund } from "./services/expiry-refund-worker.js";
import { LEDGER_DB_PATH, VAULT_ADDRESS } from "./config.js";

async function main() {
  if (!VAULT_ADDRESS) throw new Error("PAYOUT_VAULT_ADDRESS not set");
  const ledger = new Ledger(LEDGER_DB_PATH);
  const report = await runExpiryRefund(ledger, VAULT_ADDRESS as Address);
  console.log(
    `expiry-refund: ${report.refundedLines} lines refunded across ${report.batchesProcessed} batch(es)`,
  );
  for (const tx of report.txHashes) console.log(`  tx ${tx}`);
  ledger.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

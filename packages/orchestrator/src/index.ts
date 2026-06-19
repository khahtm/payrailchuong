/** Orchestrator HTTP server bootstrap. */
import Fastify from "fastify";
import cors from "@fastify/cors";
import { Ledger } from "./db/ledger.js";
import { registerRoutes } from "./routes/batch-routes.js";
import { registerClaimRoutes } from "./routes/claim-routes.js";
import { PORT, LEDGER_DB_PATH, VAULT_ADDRESS } from "./config.js";

async function main() {
  const app = Fastify({ logger: true });
  await app.register(cors, { origin: true }); // dashboard + claim page call from the browser
  const ledger = new Ledger(LEDGER_DB_PATH);
  registerRoutes(app, ledger);
  registerClaimRoutes(app, ledger);

  if (!VAULT_ADDRESS) {
    app.log.warn("PAYOUT_VAULT_ADDRESS not set — fund/claim routes will fail until deploy + .env update");
  }

  app.addHook("onClose", async () => ledger.close());
  await app.listen({ port: PORT, host: "0.0.0.0" });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

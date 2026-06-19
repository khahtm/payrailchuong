/**
 * HTTP API for the payer dashboard + claim page. JSON in/out; bigints serialized as
 * decimal strings. Minimal surface for M2 (create/fund/status/claimable/claim).
 */
import type { FastifyInstance } from "fastify";
import type { Address, Hex } from "viem";
import type { ClaimVoucher, CreateBatchInput } from "@payrail/shared";
import { Ledger } from "../db/ledger.js";
import { BatchService } from "../services/batch-service.js";
import { ClaimService } from "../services/claim-service.js";
import { reconcileBatch } from "../chain/reconciler.js";
import { VAULT_ADDRESS } from "../config.js";

function jsonSafe(obj: unknown): unknown {
  return JSON.parse(JSON.stringify(obj, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));
}

export function registerRoutes(app: FastifyInstance, ledger: Ledger) {
  const batches = new BatchService(ledger);
  const claims = new ClaimService(ledger);
  const vault = VAULT_ADDRESS as Address;

  app.get("/health", async () => ({ ok: true }));

  app.get("/batches", async () => jsonSafe(ledger.listBatches()));

  app.get("/batches/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const batch = ledger.getBatch(id);
    if (!batch) return reply.code(404).send({ error: "not found" });
    return jsonSafe({ batch, lines: ledger.getLinesByBatch(id) });
  });

  app.post("/batches", async (req) => {
    const input = req.body as CreateBatchInput;
    return jsonSafe(batches.create(input));
  });

  app.post("/batches/:id/fund", async (req) => {
    const { id } = req.params as { id: string };
    const txHash = await batches.fund(id, vault);
    return jsonSafe({ txHash });
  });

  app.post("/batches/:id/vouchers", async (req, reply) => {
    const { id } = req.params as { id: string };
    const batch = ledger.getBatch(id);
    if (!batch) return reply.code(404).send({ error: "not found" });
    const lines = ledger.getLinesByBatch(id);
    const issued = [];
    for (const line of lines) issued.push(await claims.makeClaimable(batch, line, vault));
    return jsonSafe(issued);
  });

  app.post("/claims", async (req) => {
    const body = req.body as { lineId: string; voucher: ClaimVoucher; signature: Hex };
    const txHash = await claims.executeClaim(body.lineId, body.voucher, body.signature, vault);
    return jsonSafe({ txHash });
  });

  app.get("/batches/:id/reconcile", async (req) => {
    const { id } = req.params as { id: string };
    return jsonSafe(await reconcileBatch(ledger, vault, id));
  });
}

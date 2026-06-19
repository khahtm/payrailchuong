/**
 * Recipient claim API (M4) — backs the claim page: resolve link, provision an
 * embedded wallet if needed, execute the gasless claim, optional off-ramp handoff.
 */
import type { FastifyInstance } from "fastify";
import type { Address } from "viem";
import { Ledger } from "../db/ledger.js";
import { ClaimService } from "../services/claim-service.js";
import { ClaimFlowService } from "../services/claim-flow-service.js";
import { VAULT_ADDRESS } from "../config.js";

function jsonSafe(obj: unknown): unknown {
  return JSON.parse(JSON.stringify(obj, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));
}

export function registerClaimRoutes(app: FastifyInstance, ledger: Ledger) {
  const flow = new ClaimFlowService(ledger, new ClaimService(ledger));
  const vault = VAULT_ADDRESS as Address;

  app.get("/claim/:lineId", async (req, reply) => {
    const { lineId } = req.params as { lineId: string };
    try {
      return jsonSafe(flow.resolve(lineId));
    } catch {
      return reply.code(404).send({ error: "claim line not found" });
    }
  });

  app.post("/claim/:lineId/provision", async (req) => {
    const { lineId } = req.params as { lineId: string };
    return jsonSafe(await flow.provision(lineId));
  });

  app.post("/claim/:lineId/execute", async (req) => {
    const { lineId } = req.params as { lineId: string };
    return jsonSafe(await flow.execute(lineId, vault));
  });

  app.post("/claim/:lineId/offramp", async (req) => {
    const { lineId } = req.params as { lineId: string };
    const body = (req.body ?? {}) as { localCurrency?: string };
    return jsonSafe(await flow.requestOfframp(lineId, body.localCurrency));
  });
}

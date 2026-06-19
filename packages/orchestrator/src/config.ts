/**
 * Orchestrator config — loads env, with anvil/local fallbacks so the demo runs
 * with zero real credentials. Real Arc testnet values take precedence when present.
 */
import { config as loadEnv } from "dotenv";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { existsSync } from "node:fs";
import { defineChain, type Hex } from "viem";
import { ARC_CHAIN_ID } from "@payrail/shared";

// Load the monorepo-root .env regardless of which package's CWD invoked us,
// then fall back to a CWD-local .env if present.
const here = dirname(fileURLToPath(import.meta.url));
const rootEnv = resolve(here, "../../../.env");
if (existsSync(rootEnv)) loadEnv({ path: rootEnv });
loadEnv(); // also load CWD .env (does not override already-set vars)

function env(key: string, fallback?: string): string {
  const v = process.env[key];
  if (v === undefined || v === "") {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing required env: ${key}`);
  }
  return v;
}

// Prefer real Arc RPC; fall back to local anvil for credential-free dev.
export const RPC_URL = process.env.ARC_TESTNET_RPC_URL || env("LOCAL_RPC_URL", "http://127.0.0.1:8545");
export const CHAIN_ID = Number(process.env.ARC_CHAIN_ID || ARC_CHAIN_ID);

// Prefer real keys; fall back to anvil deterministic accounts (DEV ONLY).
export const TREASURY_PRIVATE_KEY = (process.env.TREASURY_PRIVATE_KEY ||
  process.env.LOCAL_TREASURY_PRIVATE_KEY ||
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80") as Hex;
export const SIGNER_PRIVATE_KEY = (process.env.SIGNER_PRIVATE_KEY ||
  process.env.LOCAL_SIGNER_PRIVATE_KEY ||
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d") as Hex;
export const RELAYER_PRIVATE_KEY = (process.env.RELAYER_PRIVATE_KEY ||
  process.env.LOCAL_RELAYER_PRIVATE_KEY ||
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a") as Hex;

export const VAULT_ADDRESS = (process.env.PAYOUT_VAULT_ADDRESS || "") as Hex;
export const USDC_NATIVE_ADDRESS = (process.env.USDC_NATIVE_ADDRESS ||
  "0x3600000000000000000000000000000000000000") as Hex;

export const PORT = Number(process.env.ORCHESTRATOR_PORT || 8787);
const repoRoot = resolve(here, "../../..");
// Resolve relative DB paths against the repo root so the path is stable no matter
// which package's CWD launched the process (orchestrator, demo, test).
const rawDbPath = process.env.LEDGER_DB_PATH || "./packages/orchestrator/payrail-ledger.sqlite";
export const LEDGER_DB_PATH = resolve(repoRoot, rawDbPath);
export const CLAIM_LINK_BASE_URL = process.env.CLAIM_LINK_BASE_URL || "http://localhost:3000/claim";
export const CLAIM_EXPIRY_DAYS = Number(process.env.CLAIM_EXPIRY_DAYS || 14);
export const EXPLORER_URL = process.env.ARC_EXPLORER_URL || "https://testnet.arcscan.app";

/** viem chain object for Arc (or the anvil stand-in running at CHAIN_ID). */
export const arcChain = defineChain({
  id: CHAIN_ID,
  name: "Arc",
  nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 6 },
  rpcUrls: { default: { http: [RPC_URL] } },
  blockExplorers: { default: { name: "ArcScan", url: EXPLORER_URL } },
});

/**
 * M7 integration test — expiry -> refund worker. Fund a 2-line batch, claim one, leave
 * one unclaimed, advance chain time past the (tiny) claim window, run the worker, and
 * assert the unclaimed line refunds to the payer and the ledger marks it expired-refunded.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { execSync } from "node:child_process";
import { readFileSync, existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createPublicClient, createWalletClient, http, defineChain, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const RPC = "http://127.0.0.1:8549";
const CHAIN_ID = 5042002;
const TREASURY_PK = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80" as Hex;
const TREASURY_ADDR = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266" as Address;
const SIGNER_ADDR = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" as Address;
const RELAYER_ADDR = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC" as Address;
const R1 = "0x90F79bf6EB2c4f870365E785982E1f101E93b906" as Address;
const R2 = "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65" as Address;

const anvilChain = defineChain({
  id: CHAIN_ID, name: "AnvilArc",
  nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 6 },
  rpcUrls: { default: { http: [RPC] } },
});

let anvil: ChildProcess;
let vaultAddr: Address;
let pc: ReturnType<typeof createPublicClient>;
const dbPath = resolve(__dirname, "test-ledger-m7.sqlite");
let mod: typeof import("../src/lib.js");

async function waitForRpc(client: ReturnType<typeof createPublicClient>, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try { await client.getChainId(); return; } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  throw new Error("anvil RPC did not become ready");
}

before(async () => {
  const artifactPath = resolve(__dirname, "../../contracts/out/PayoutVault.sol/PayoutVault.json");
  if (!existsSync(artifactPath)) execSync("forge build", { cwd: resolve(__dirname, "../../contracts"), stdio: "inherit" });
  anvil = spawn(process.platform === "win32" ? "anvil.exe" : "anvil", ["--chain-id", String(CHAIN_ID), "--port", "8549", "--silent"], { stdio: "ignore" });

  pc = createPublicClient({ chain: anvilChain, transport: http(RPC) });
  await waitForRpc(pc);
  const artifact = JSON.parse(readFileSync(artifactPath, "utf8"));
  const deployer = createWalletClient({ account: privateKeyToAccount(TREASURY_PK), chain: anvilChain, transport: http(RPC) });
  // claimExpiry = 1 second so we can advance past it quickly
  const hash = await deployer.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode.object as Hex, args: [SIGNER_ADDR, RELAYER_ADDR, 1n] });
  vaultAddr = (await pc.waitForTransactionReceipt({ hash })).contractAddress as Address;

  process.env.ARC_TESTNET_RPC_URL = RPC;
  process.env.ARC_CHAIN_ID = String(CHAIN_ID);
  process.env.PAYOUT_VAULT_ADDRESS = vaultAddr;
  process.env.LEDGER_DB_PATH = dbPath;
  // Keep default CLAIM_EXPIRY_DAYS so voucher deadlines stay far-future (claims succeed);
  // the worker's expiryMs:0 override drives the off-chain gate, contract enforces real expiry.
  if (existsSync(dbPath)) rmSync(dbPath);
  mod = await import("../src/lib.js");
});

after(async () => {
  if (anvil) anvil.kill();
  for (const ext of ["", "-wal", "-shm"]) { const p = dbPath + ext; if (existsSync(p)) rmSync(p); }
});

test("unclaimed line refunds to payer after expiry; ledger marks expired-refunded", async () => {
  const { Ledger, BatchService, ClaimService, runExpiryRefund } = mod;
  const ledger = new Ledger(dbPath);
  const batchSvc = new BatchService(ledger);
  const claimSvc = new ClaimService(ledger);

  const { batch, lines } = batchSvc.create({
    payer: TREASURY_ADDR,
    lines: [
      { recipientRef: "claims@example.com", destChain: "arc", amount: "10.00", recipientAddress: R1 },
      { recipientRef: "ghosts@example.com", destChain: "arc", amount: "25.00", recipientAddress: R2 },
    ],
  });
  await batchSvc.fund(batch.id, vaultAddr);

  // claim only the first line
  const claimLine = lines[0];
  const issued = await claimSvc.makeClaimable(batch, claimLine, vaultAddr);
  await claimSvc.executeClaim(claimLine.id, issued.voucher, issued.signature, vaultAddr);

  // advance chain time past the 1s claim window
  await pc.request({ method: "evm_increaseTime" as any, params: [10] as any });
  await pc.request({ method: "evm_mine" as any, params: [] as any });

  const payerBefore = await pc.getBalance({ address: TREASURY_ADDR });
  const report = await runExpiryRefund(ledger, vaultAddr, { expiryMs: 0 });

  assert.equal(report.refundedLines, 1, "exactly the unclaimed line refunds");
  const payerAfter = await pc.getBalance({ address: TREASURY_ADDR });
  assert.equal(payerAfter - payerBefore, 25_000_000n, "payer refunded the unclaimed 25 USDC");

  assert.equal(ledger.getLine(lines[1].id)!.status, "expired-refunded");
  assert.equal(ledger.getLine(claimLine.id)!.status, "settled"); // claimed line untouched
  ledger.close();
});

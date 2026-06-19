/**
 * M2 integration test — real chain (anvil stand-in for Arc, chain id 5042002).
 * Flow: create a 5-line all-Arc batch -> fund once -> issue vouchers -> all claim
 * gasless via relayer -> assert recipient balances + ledger reconciles to base unit.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { execSync } from "node:child_process";
import { readFileSync, existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import {
  createPublicClient,
  createWalletClient,
  http,
  defineChain,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const RPC = "http://127.0.0.1:8545";
const CHAIN_ID = 5042002;

const TREASURY_PK = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80" as Hex;
const SIGNER_ADDR = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" as Address;
const RELAYER_ADDR = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC" as Address;
// anvil accounts [3..7] — recipients
const RECIPIENTS: Address[] = [
  "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
  "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65",
  "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc",
  "0x976EA74026E726554dB657fA54763abd0C3a0aa9",
  "0x14dC79964da2C08b23698B3D3cc7Ca32193d9955",
];

const anvilChain = defineChain({
  id: CHAIN_ID,
  name: "AnvilArc",
  nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 6 },
  rpcUrls: { default: { http: [RPC] } },
});

let anvil: ChildProcess;
let vaultAddr: Address;
const dbPath = resolve(__dirname, "test-ledger.sqlite");

// Loaded via dynamic import after env is set so the orchestrator singletons bind correctly.
let mod: typeof import("../src/index-test-exports.js");

async function waitForRpc(publicClient: ReturnType<typeof createPublicClient>, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      await publicClient.getChainId();
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error("anvil RPC did not become ready");
}

before(async () => {
  // Ensure contract artifact exists.
  const artifactPath = resolve(__dirname, "../../contracts/out/PayoutVault.sol/PayoutVault.json");
  if (!existsSync(artifactPath)) {
    execSync("forge build", { cwd: resolve(__dirname, "../../contracts"), stdio: "inherit" });
  }

  // No shell: true — otherwise kill() kills the shell and leaks a zombie anvil.
  // anvil is a native exe on PATH (anvil.exe on Windows), so it spawns directly.
  anvil = spawn(process.platform === "win32" ? "anvil.exe" : "anvil", ["--chain-id", String(CHAIN_ID), "--port", "8545", "--silent"], {
    stdio: "ignore",
  });

  const publicClient = createPublicClient({ chain: anvilChain, transport: http(RPC) });
  await waitForRpc(publicClient);

  // Deploy PayoutVault(signer, relayer, 14 days).
  const artifact = JSON.parse(readFileSync(artifactPath, "utf8"));
  const deployer = createWalletClient({ account: privateKeyToAccount(TREASURY_PK), chain: anvilChain, transport: http(RPC) });
  const hash = await deployer.deployContract({
    abi: artifact.abi,
    bytecode: artifact.bytecode.object as Hex,
    args: [SIGNER_ADDR, RELAYER_ADDR, 14n * 86400n],
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  vaultAddr = receipt.contractAddress as Address;

  // Wire env BEFORE importing orchestrator modules.
  process.env.ARC_TESTNET_RPC_URL = RPC;
  process.env.ARC_CHAIN_ID = String(CHAIN_ID);
  process.env.PAYOUT_VAULT_ADDRESS = vaultAddr;
  process.env.LEDGER_DB_PATH = dbPath;
  if (existsSync(dbPath)) rmSync(dbPath);

  mod = await import("../src/index-test-exports.js");
});

after(async () => {
  if (anvil) anvil.kill();
  for (const ext of ["", "-wal", "-shm"]) {
    const p = dbPath + ext;
    if (existsSync(p)) rmSync(p);
  }
});

test("5 all-Arc lines: fund once, all claim gasless, ledger reconciles", async () => {
  const { Ledger, BatchService, ClaimService, reconcileBatch, publicClient } = mod;
  const ledger = new Ledger(dbPath);
  const batchSvc = new BatchService(ledger);
  const claimSvc = new ClaimService(ledger);

  // create batch
  const { batch, lines } = batchSvc.create({
    payer: privateKeyToAccount(TREASURY_PK).address,
    lines: RECIPIENTS.map((addr, i) => ({
      recipientRef: `recipient${i}@example.com`,
      destChain: "arc",
      amount: `${(i + 1) * 10}.00`, // 10,20,30,40,50 USDC
      recipientAddress: addr,
    })),
  });
  assert.equal(lines.length, 5);

  // capture recipient balances before
  const before = await Promise.all(RECIPIENTS.map((a) => publicClient.getBalance({ address: a })));

  // fund once
  const fundTx = await batchSvc.fund(batch.id, vaultAddr);
  assert.match(fundTx, /^0x[0-9a-f]+$/);
  assert.equal(ledger.getBatch(batch.id)!.status, "funded");

  // issue vouchers + claim each (gasless via relayer)
  const freshLines = ledger.getLinesByBatch(batch.id);
  for (const line of freshLines) {
    const issued = await claimSvc.makeClaimable(batch, line, vaultAddr);
    await claimSvc.executeClaim(line.id, issued.voucher, issued.signature, vaultAddr);
  }

  // all lines settled
  for (const line of ledger.getLinesByBatch(batch.id)) {
    assert.equal(line.status, "settled", `line ${line.id} should be settled`);
  }

  // recipient balances increased by exactly their amounts
  const after = await Promise.all(RECIPIENTS.map((a) => publicClient.getBalance({ address: a })));
  for (let i = 0; i < RECIPIENTS.length; i++) {
    const expected = BigInt((i + 1) * 10) * 1_000_000n;
    assert.equal(after[i] - before[i], expected, `recipient ${i} balance delta`);
  }

  // ledger reconciles to chain, base-unit exact
  const recon = await reconcileBatch(ledger, vaultAddr, batch.id);
  assert.ok(recon.ok, `reconcile failed: ${JSON.stringify(recon, (_k, v) => (typeof v === "bigint" ? v.toString() : v))}`);
  assert.equal(recon.totalClaimedChain, 150_000_000n); // 10+20+30+40+50 USDC
  assert.equal(recon.totalClaimedChain, recon.totalClaimedLedger);

  ledger.close();
});

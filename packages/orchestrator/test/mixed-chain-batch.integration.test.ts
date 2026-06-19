/**
 * M3 integration test — mixed batch (Arc same-chain + cross-chain via mock CCTP).
 * Flow: 3 Arc + 2 base-sepolia lines -> fund once -> claim all gasless -> assert all
 * settle, cross-chain lines run the bridge stages and "mint" to the recipient, and
 * the ledger reconciles to the base unit.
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
const RPC = "http://127.0.0.1:8547";
const CHAIN_ID = 5042002;
const TREASURY_PK = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80" as Hex;
const SIGNER_ADDR = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" as Address;
const RELAYER_ADDR = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC" as Address;
const RECIPIENTS: Address[] = [
  "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
  "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65",
  "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc",
  "0x976EA74026E726554dB657fA54763abd0C3a0aa9",
  "0x14dC79964da2C08b23698B3D3cc7Ca32193d9955",
];
// 3 same-chain (arc) + 2 cross-chain
const DEST_CHAINS = ["arc", "arc", "arc", "base-sepolia", "arbitrum-sepolia"];

const anvilChain = defineChain({
  id: CHAIN_ID,
  name: "AnvilArc",
  nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 6 },
  rpcUrls: { default: { http: [RPC] } },
});

let anvil: ChildProcess;
let vaultAddr: Address;
const dbPath = resolve(__dirname, "test-ledger-mixed.sqlite");
let mod: typeof import("../src/lib.js");

async function waitForRpc(pc: ReturnType<typeof createPublicClient>, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      await pc.getChainId();
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error("anvil RPC did not become ready");
}

before(async () => {
  const artifactPath = resolve(__dirname, "../../contracts/out/PayoutVault.sol/PayoutVault.json");
  if (!existsSync(artifactPath)) {
    execSync("forge build", { cwd: resolve(__dirname, "../../contracts"), stdio: "inherit" });
  }
  anvil = spawn(process.platform === "win32" ? "anvil.exe" : "anvil", ["--chain-id", String(CHAIN_ID), "--port", "8547", "--silent"], { stdio: "ignore" });

  const pc = createPublicClient({ chain: anvilChain, transport: http(RPC) });
  await waitForRpc(pc);

  const artifact = JSON.parse(readFileSync(artifactPath, "utf8"));
  const deployer = createWalletClient({ account: privateKeyToAccount(TREASURY_PK), chain: anvilChain, transport: http(RPC) });
  const hash = await deployer.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode.object as Hex, args: [SIGNER_ADDR, RELAYER_ADDR, 14n * 86400n] });
  const receipt = await pc.waitForTransactionReceipt({ hash });
  vaultAddr = receipt.contractAddress as Address;

  process.env.ARC_TESTNET_RPC_URL = RPC;
  process.env.ARC_CHAIN_ID = String(CHAIN_ID);
  process.env.PAYOUT_VAULT_ADDRESS = vaultAddr;
  process.env.LEDGER_DB_PATH = dbPath;
  if (existsSync(dbPath)) rmSync(dbPath);

  mod = await import("../src/lib.js");
});

after(async () => {
  if (anvil) anvil.kill();
  for (const ext of ["", "-wal", "-shm"]) {
    const p = dbPath + ext;
    if (existsSync(p)) rmSync(p);
  }
});

test("mixed batch: same-chain + cross-chain all settle, ledger reconciles", async () => {
  const { Ledger, BatchService, ClaimService, reconcileBatch, publicClient } = mod;
  const ledger = new Ledger(dbPath);
  const batchSvc = new BatchService(ledger);
  const claimSvc = new ClaimService(ledger); // default MockBridgeAdapter

  const { batch } = batchSvc.create({
    payer: privateKeyToAccount(TREASURY_PK).address,
    lines: RECIPIENTS.map((addr, i) => ({
      recipientRef: `payee${i}@example.com`,
      destChain: DEST_CHAINS[i],
      amount: `${(i + 1) * 10}.00`,
      recipientAddress: addr,
    })),
  });

  const before = await Promise.all(RECIPIENTS.map((a) => publicClient.getBalance({ address: a })));
  await batchSvc.fund(batch.id, vaultAddr);

  for (const line of ledger.getLinesByBatch(batch.id)) {
    const issued = await claimSvc.makeClaimable(batch, line, vaultAddr);
    await claimSvc.executeClaim(line.id, issued.voucher, issued.signature, vaultAddr);
  }

  const lines = ledger.getLinesByBatch(batch.id);
  for (const line of lines) {
    assert.equal(line.status, "settled", `line ${line.recipientRef} should settle`);
    if (line.destChain !== "arc") {
      assert.equal(line.bridgeStage, "minted", `cross-chain ${line.recipientRef} should be minted`);
      assert.match(line.destTxHash!, /^0x[0-9a-f]+$/);
    }
  }

  // every recipient (same-chain release OR cross-chain mint) received exactly their amount
  const after = await Promise.all(RECIPIENTS.map((a) => publicClient.getBalance({ address: a })));
  for (let i = 0; i < RECIPIENTS.length; i++) {
    assert.equal(after[i] - before[i], BigInt((i + 1) * 10) * 1_000_000n, `recipient ${i} balance`);
  }

  const recon = await reconcileBatch(ledger, vaultAddr, batch.id);
  assert.ok(recon.ok, "reconcile failed");
  assert.equal(recon.totalClaimedChain, 150_000_000n);
  ledger.close();
});

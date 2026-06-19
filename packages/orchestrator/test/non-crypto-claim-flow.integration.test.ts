/**
 * M4 integration test — non-crypto recipient (no wallet) claims from a link:
 * resolve (needsWallet) -> provision embedded wallet (mock Circle Wallets) -> gasless
 * claim -> settled, funds land at the provisioned address -> off-ramp handoff (mock).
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
const RPC = "http://127.0.0.1:8548";
const CHAIN_ID = 5042002;
const TREASURY_PK = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80" as Hex;
const SIGNER_ADDR = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" as Address;
const RELAYER_ADDR = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC" as Address;

const anvilChain = defineChain({
  id: CHAIN_ID,
  name: "AnvilArc",
  nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 6 },
  rpcUrls: { default: { http: [RPC] } },
});

let anvil: ChildProcess;
let vaultAddr: Address;
const dbPath = resolve(__dirname, "test-ledger-m4.sqlite");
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
  if (!existsSync(artifactPath)) execSync("forge build", { cwd: resolve(__dirname, "../../contracts"), stdio: "inherit" });
  anvil = spawn(process.platform === "win32" ? "anvil.exe" : "anvil", ["--chain-id", String(CHAIN_ID), "--port", "8548", "--silent"], { stdio: "ignore" });

  const pc = createPublicClient({ chain: anvilChain, transport: http(RPC) });
  await waitForRpc(pc);
  const artifact = JSON.parse(readFileSync(artifactPath, "utf8"));
  const deployer = createWalletClient({ account: privateKeyToAccount(TREASURY_PK), chain: anvilChain, transport: http(RPC) });
  const hash = await deployer.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode.object as Hex, args: [SIGNER_ADDR, RELAYER_ADDR, 14n * 86400n] });
  vaultAddr = (await pc.waitForTransactionReceipt({ hash })).contractAddress as Address;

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

test("non-crypto recipient provisions wallet then claims gasless", async () => {
  const { Ledger, BatchService, ClaimService, ClaimFlowService, publicClient } = mod;
  const ledger = new Ledger(dbPath);
  const batchSvc = new BatchService(ledger);
  const flow = new ClaimFlowService(ledger, new ClaimService(ledger));

  // recipient has NO wallet address (non-crypto)
  const { batch, lines } = batchSvc.create({
    payer: privateKeyToAccount(TREASURY_PK).address,
    lines: [{ recipientRef: "freelancer@example.com", destChain: "arc", amount: "75.00" }],
  });
  const lineId = lines[0].id;
  await batchSvc.fund(batch.id, vaultAddr);

  // resolve -> needs a wallet
  const res = flow.resolve(lineId);
  assert.equal(res.needsWallet, true);
  assert.equal(res.amount, "75000000");

  // provision embedded wallet
  const wallet = await flow.provision(lineId);
  assert.match(wallet.address, /^0x[0-9a-fA-F]{40}$/);
  assert.equal(wallet.alreadyHad, false);

  const before = await publicClient.getBalance({ address: wallet.address as Address });

  // gasless claim
  const { status } = await flow.execute(lineId, vaultAddr);
  assert.equal(status, "settled");

  const after = await publicClient.getBalance({ address: wallet.address as Address });
  assert.equal(after - before, 75_000_000n);

  // off-ramp handoff (mock, no fiat custody)
  const handoff = await flow.requestOfframp(lineId, "VND");
  assert.equal(handoff.status, "handed-off");
  assert.match(handoff.ref, /^offramp-/);
  assert.equal(ledger.getLine(lineId)!.offrampRef, handoff.ref);

  ledger.close();
});

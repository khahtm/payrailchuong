# PayRail — Global Payouts Rail on Arc

Fund a batch once in USDC on Arc; recipients across multiple chains claim **gasless** via a link.
No wallet, no gas, no wrapped tokens. Off-ramp routed to licensed partners (stubbed in v1).

> **Build status: M0–M7 complete (testnet/local).** Scaffold + connectivity, `PayoutVault` with full
> Foundry tests, batch engine + same-chain gasless claim, **cross-chain fan-out (mock Bridge Kit/CCTP)**,
> **claim page + embedded-wallet provisioning (mock Circle Wallets)**, **payer dashboard money-shot**,
> **landing page**, and **compliance stubs + expiry→refund worker**. External integrations (Bridge Kit,
> Circle Wallets, off-ramp, real Arc deploy) are **clearly-marked mocks/stubs** pending credentials —
> see "Swapping in real integrations" below. Runs end-to-end on local anvil with zero credentials.

## Architecture

```
packages/
  contracts/    # Foundry — PayoutVault.sol + tests + deploy
  shared/       # types, EIP-712 ClaimVoucher, USDC base-unit + chain helpers
  orchestrator/ # batch engine, claim service, SQLite ledger, reconciler, HTTP API
  demo/         # seed script: 1 payer, 5 all-Arc recipients (mixed chains via the dashboard)
  web/          # Next.js landing + payer dashboard (live money-shot) + recipient claim page
```

### Mock/stub boundaries (swap for real integrations later)
| Concern | Mock file | Replace with |
|---|---|---|
| Cross-chain bridge | `orchestrator/src/chain/bridge-adapter.ts` | Circle Bridge Kit (CCTP V2) SDK |
| Wallet provisioning | `orchestrator/src/services/wallet-provisioning-stub.ts` | Circle Programmable/Embedded Wallets |
| Fiat off-ramp | `orchestrator/src/services/offramp-partner-stub.ts` | Licensed partner API |
| Sanctions / KYB / KYC | `orchestrator/src/services/sanctions-screen-stub.ts`, `compliance-kyb-kyc-stub.ts` | Licensed screening providers |

- **PayoutVault** (`packages/contracts/src/PayoutVault.sol`): escrows a funded batch on Arc; releases
  per-recipient on a valid server-signed EIP-712 voucher; refunds expired/unclaimed lines to the payer.
  USDC is native on Arc, so funding arrives as `msg.value` (PRD §8).
- **Orchestrator**: creates/validates batches, screens recipients (stub), funds the vault once, signs
  per-line vouchers + claim links, submits gasless claims via the relayer, and reconciles the ledger
  against on-chain events to the base unit.

## Prerequisites

- Node ≥ 20 (uses the built-in `node:sqlite` — **Node 24 recommended**), pnpm, Foundry (`forge`, `anvil`, `cast`).

## Setup

```bash
pnpm install
cp .env.example .env        # defaults already target local anvil — no credentials needed
pnpm --filter @payrail/shared build
```

## Run the local demo (no credentials)

No Arc testnet access required — a local **anvil** node stands in for Arc (chain id 5042002).

```bash
# 1. Contracts: run tests, then start a local Arc-like chain
pnpm test:contracts                       # forge test — 15 tests
pnpm anvil                                # terminal A: anvil --chain-id 5042002

# 2. Deploy PayoutVault to anvil (terminal B)
RPC_URL=local pnpm deploy:vault           # prints "PayoutVault deployed at: 0x..."
#   copy that address into .env -> PAYOUT_VAULT_ADDRESS=

# 3. Smoke + seed the demo batch
pnpm smoke                                # prints chain id + treasury balance + USDC decimals
pnpm demo:seed                            # 5 all-Arc lines: fund once -> all claim gasless -> reconcile
```

## Tests

```bash
pnpm test:contracts   # Foundry: fund sum check, valid claim, replay, expiry refund, wrong-signer, fuzz
pnpm --filter @payrail/shared test       # USDC units + EIP-712 voucher roundtrip
pnpm --filter @payrail/orchestrator test # M2 integration: spawns anvil, deploys, full batch flow, reconcile
```

The orchestrator integration test self-manages anvil + deploy, so it runs standalone.

## Full UI demo (landing + dashboard money-shot + claim page)

```bash
# with anvil running + vault deployed + PAYOUT_VAULT_ADDRESS in .env:
pnpm orchestrator                # terminal C: HTTP API on :8787 (CORS enabled)
pnpm --filter @payrail/web dev   # terminal D: http://localhost:3000
```
- `/` — landing page (PRD §9: hero, problem, how-it-works fan-out visual, trust, use cases, why Arc, CTA).
- `/dashboard` — **New demo batch → Fund once → Pay all ▸**, then watch lines move
  `pending → routing → claimable → claimed/settled` live across Arc + 2 chains.
- `/claim?lineId=<id>` — recipient flow: provision embedded wallet (if non-crypto) → gasless claim →
  "Cash out via licensed partner" (mock off-ramp).

## Expiry → refund worker (M7)

```bash
pnpm --filter @payrail/orchestrator worker:expiry   # refunds expired unclaimed lines to the payer
```

## 60-second demo script

1. `pnpm anvil` → `RPC_URL=local pnpm deploy:vault` → put the address in `.env`.
2. `pnpm orchestrator` + `pnpm --filter @payrail/web dev`.
3. Open `/dashboard` → **New demo batch** → **Fund once** → **Pay all ▸**. Watch 5 lines settle live
   across Arc + Base + Arbitrum (3 same-chain releases, 2 cross-chain mints).
4. Open `/` to show the landing page (the credibility surface).
5. `pnpm demo:seed` in a terminal for the headless same-chain proof (fund once → 5 gasless claims → reconcile OK).

## Swapping in real integrations

See the mock/stub table above. Each adapter has a `BOUNDARY:` comment marking where the real SDK/API drops in.

## Using real Arc testnet (later)

Fund keys from the Circle faucet (https://faucet.circle.com, Arc Testnet), then set the real
`ARC_TESTNET_RPC_URL`, `TREASURY_/SIGNER_/RELAYER_PRIVATE_KEY`, and `PAYOUT_VAULT_ADDRESS` in `.env`.
Verify CCTP domains + USDC addresses against Circle docs before wiring cross-chain routes (PRD §13).

## Configuration

See `.env.example`. Money is always handled in USDC **base units** (6 decimals, bigint) — never floats.

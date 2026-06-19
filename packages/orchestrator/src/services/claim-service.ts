/**
 * Claim service — issues claimable vouchers and executes gasless claims (relayer
 * sponsors gas). Same-chain (Arc) lines settle immediately; cross-chain lines
 * (destDomain != 0) drive the bridge (burn->mint) and settle once minted on dest.
 */
import type { Address, Hex } from "viem";
import type { Batch, ClaimVoucher, PayoutLine } from "@payrail/shared";
import { Ledger } from "../db/ledger.js";
import { issueVoucher, type IssuedVoucher } from "./voucher-service.js";
import { submitClaim, readClaimed } from "../chain/vault-client.js";
import { MockBridgeAdapter, type BridgeAdapter } from "../chain/bridge-adapter.js";

export class ClaimService {
  constructor(
    private ledger: Ledger,
    private bridge: BridgeAdapter = new MockBridgeAdapter(),
  ) {}

  /** Issue a signed voucher + link and mark the line claimable. */
  async makeClaimable(batch: Batch, line: PayoutLine, vault: Address): Promise<IssuedVoucher> {
    const issued = await issueVoucher(batch, line, vault);
    this.ledger.setLineStatus(line.id, "claimable", { claimVoucherId: issued.voucherId });
    return issued;
  }

  /**
   * Execute a gasless claim. `appLineId` ties the on-chain bytes32 lineId back to the
   * ledger row (keccak is one-way, so the app id travels with the claim request).
   */
  async executeClaim(
    appLineId: string,
    voucher: ClaimVoucher,
    signature: Hex,
    vault: Address,
  ): Promise<Hex> {
    let txHash: Hex;
    try {
      txHash = await submitClaim(vault, voucher, signature);
    } catch (err) {
      this.ledger.setLineStatus(appLineId, "failed");
      throw err;
    }

    const onchainClaimed = await readClaimed(vault, voucher.lineId);
    if (!onchainClaimed) {
      this.ledger.setLineStatus(appLineId, "failed");
      throw new Error(`Claim tx mined but line ${appLineId} not marked claimed on-chain`);
    }

    // Same-chain release is final immediately.
    if (voucher.destDomain === 0n) {
      this.ledger.setLineStatus(appLineId, "settled", { claimTxHash: txHash });
      return txHash;
    }

    // Cross-chain: funds reached the relayer; drive the bridge (burn -> mint).
    this.ledger.setLineStatus(appLineId, "claimed", { claimTxHash: txHash });
    const line = this.ledger.getLine(appLineId);
    const result = await this.bridge.bridge(
      {
        destChainKey: line?.destChain ?? "unknown",
        destDomain: Number(voucher.destDomain),
        recipient: voucher.recipient,
        amount: voucher.amount,
      },
      (stage) => this.ledger.setLineBridge(appLineId, stage),
    );
    this.ledger.setLineBridge(appLineId, "minted", result.destTxHash);
    this.ledger.setLineStatus(appLineId, "settled");
    return txHash;
  }
}

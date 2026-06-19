/**
 * Recipient-facing claim flow (PRD §5 claim service, M4):
 *   resolve link -> provision embedded wallet if recipient has none (mock Circle Wallets)
 *   -> issue + sign voucher with the resolved address -> gasless claim (relayer)
 *   -> optional off-ramp handoff to a licensed partner (mock).
 *
 * Server-side signing keeps the signer key off the client; the link only needs the
 * line id for non-crypto recipients (address is bound at claim).
 */
import type { Address, Hex } from "viem";
import type { PayoutLine } from "@payrail/shared";
import { resolveChain } from "@payrail/shared";
import { Ledger } from "../db/ledger.js";
import { ClaimService } from "./claim-service.js";
import { issueVoucher } from "./voucher-service.js";
import {
  MockCircleWalletsAdapter,
  type WalletProvisioningAdapter,
  type ProvisionedWallet,
} from "./wallet-provisioning-stub.js";
import { MockOfframpPartnerAdapter, type OfframpAdapter, type OfframpHandoff } from "./offramp-partner-stub.js";
import { kycCheckRecipient } from "./compliance-kyb-kyc-stub.js";

export interface ClaimResolution {
  lineId: string;
  recipientRef: string;
  amount: string; // base units (string for JSON)
  destChain: string;
  destChainName: string;
  status: string;
  needsWallet: boolean;
}

export class ClaimFlowService {
  constructor(
    private ledger: Ledger,
    private claims: ClaimService,
    private wallets: WalletProvisioningAdapter = new MockCircleWalletsAdapter(),
    private offramp: OfframpAdapter = new MockOfframpPartnerAdapter(),
  ) {}

  resolve(appLineId: string): ClaimResolution {
    const line = this.require(appLineId);
    return {
      lineId: line.id,
      recipientRef: line.recipientRef,
      amount: line.amount.toString(),
      destChain: line.destChain,
      destChainName: resolveChain(line.destChain).displayName,
      status: line.status,
      needsWallet: !line.recipientAddress,
    };
  }

  /** Provision an embedded wallet for a non-crypto recipient (idempotent). */
  async provision(appLineId: string): Promise<ProvisionedWallet & { alreadyHad: boolean }> {
    const line = this.require(appLineId);
    // KYC boundary stub (always passes in v1).
    if (kycCheckRecipient(line.recipientRef).status === "fail") {
      throw new Error(`Recipient KYC failed for ${line.recipientRef}`);
    }
    if (line.recipientAddress) {
      return { walletId: "existing", address: line.recipientAddress, provider: "pre-bound", alreadyHad: true };
    }
    const wallet = await this.wallets.provisionWallet(line.recipientRef);
    this.ledger.setLineRecipient(line.id, wallet.address);
    return { ...wallet, alreadyHad: false };
  }

  /** Issue + sign a voucher for the resolved address and execute the gasless claim. */
  async execute(appLineId: string, vault: Address): Promise<{ txHash: Hex; status: string }> {
    const line = this.require(appLineId);
    if (!line.recipientAddress) throw new Error("Recipient wallet not provisioned — call provision first");
    const batch = this.ledger.getBatch(line.batchId);
    if (!batch) throw new Error(`Unknown batch ${line.batchId}`);

    const issued = await issueVoucher(batch, line, vault);
    this.ledger.setLineStatus(line.id, "claimable", { claimVoucherId: issued.voucherId });
    const txHash = await this.claims.executeClaim(line.id, issued.voucher, issued.signature, vault);
    return { txHash, status: this.ledger.getLine(line.id)!.status };
  }

  /** Hand off the claimed amount to a licensed off-ramp partner (mock). */
  async requestOfframp(appLineId: string, localCurrency = "VND"): Promise<OfframpHandoff> {
    const line = this.require(appLineId);
    const handoff = await this.offramp.handoff(line.recipientRef, line.amount, localCurrency);
    this.ledger.setLineOfframp(line.id, handoff.ref);
    return handoff;
  }

  private require(appLineId: string): PayoutLine {
    const line = this.ledger.getLine(appLineId);
    if (!line) throw new Error(`Unknown line ${appLineId}`);
    return line;
  }
}

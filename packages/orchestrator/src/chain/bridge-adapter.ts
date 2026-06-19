/**
 * Bridge adapter — CCTP V2 Fast Transfer (burn on Arc -> mint native USDC on dest).
 *
 * BOUNDARY: in production this wraps Circle's Bridge Kit SDK:
 *   kit.bridge({ from: Arc, to: <chain>, amount }) + kit.on('approving'|'burning'|
 *   'attesting'|'minting', ...). Verify CCTP domains + USDC addresses against Circle
 *   docs before wiring real routes (PRD §0, §13).
 *
 * The MockBridgeAdapter below emits the same stage sequence and simulates the mint by
 * having the relayer forward the (already-claimed) funds to the recipient. Swap this
 * for the real SDK adapter once the Circle skills plugin + creds are available.
 */
import type { Address, Hex } from "viem";
import type { BridgeStage } from "@payrail/shared";
import { relayerSendNative } from "./vault-client.js";

export interface BridgeRequest {
  destChainKey: string;
  destDomain: number;
  recipient: Address;
  amount: bigint;
}

export interface BridgeResult {
  destTxHash: Hex;
}

export interface BridgeAdapter {
  bridge(req: BridgeRequest, onStage: (stage: BridgeStage) => void): Promise<BridgeResult>;
}

const STAGES: BridgeStage[] = ["approving", "burning", "attesting", "minting"];

export class MockBridgeAdapter implements BridgeAdapter {
  constructor(private stageDelayMs = 0) {}

  async bridge(req: BridgeRequest, onStage: (stage: BridgeStage) => void): Promise<BridgeResult> {
    for (const stage of STAGES) {
      onStage(stage);
      if (this.stageDelayMs > 0) await new Promise((r) => setTimeout(r, this.stageDelayMs));
    }
    // Simulate native USDC minting on the destination by forwarding to the recipient.
    // (Funds reached the relayer when the cross-chain line was claimed.)
    const destTxHash = await relayerSendNative(req.recipient, req.amount);
    onStage("minted");
    return { destTxHash };
  }
}

/**
 * Fiat off-ramp — STUB (PRD §3.6, §13: PayRail NEVER touches fiat; conversion is done
 * by a licensed local partner via their API).
 *
 * BOUNDARY: production POSTs to OFFRAMP_PARTNER_API_BASE to hand off a claimed USDC
 * amount for VND (etc.) conversion. The mock returns a partner reference only — no
 * conversion, no custody. This keeps PayRail off the money-transmitter surface.
 */
import { randomUUID } from "node:crypto";

export interface OfframpHandoff {
  ref: string;
  partner: string;
  status: "handed-off";
  note: string;
}

export interface OfframpAdapter {
  handoff(recipientRef: string, amountBaseUnits: bigint, localCurrency: string): Promise<OfframpHandoff>;
}

export class MockOfframpPartnerAdapter implements OfframpAdapter {
  async handoff(recipientRef: string, _amountBaseUnits: bigint, localCurrency: string): Promise<OfframpHandoff> {
    return {
      ref: `offramp-${randomUUID().slice(0, 8)}`,
      partner: "Licensed Local Partner (mock)",
      status: "handed-off",
      note: `USDC handed off to a licensed partner for ${localCurrency} conversion. PayRail never custodies or converts fiat.`,
    };
  }
}

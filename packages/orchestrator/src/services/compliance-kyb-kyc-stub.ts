/**
 * KYB / KYC boundary — STUB (PRD §4 non-goal: model the data, don't build the engine).
 *
 * BOUNDARY: production routes these to a licensed-partner / vendor KYC-KYB provider.
 * The shapes below model what real checks return so callers can branch on status now;
 * the mock always passes. Wire to a real provider before handling real funds.
 */
export type ComplianceStatus = "pass" | "review" | "fail";

export interface ComplianceResult {
  status: ComplianceStatus;
  provider: string;
  note: string;
}

/** Know-Your-Business check on the payer (called at batch creation). */
export function kybCheckPayer(payer: string): ComplianceResult {
  // BOUNDARY: replace with licensed KYB provider.
  void payer;
  return { status: "pass", provider: "kyb-provider (stub)", note: "KYB not enforced in v1" };
}

/** Know-Your-Customer check on the recipient (called at wallet provisioning / claim). */
export function kycCheckRecipient(recipientRef: string): ComplianceResult {
  // BOUNDARY: replace with licensed KYC provider.
  void recipientRef;
  return { status: "pass", provider: "kyc-provider (stub)", note: "KYC not enforced in v1" };
}

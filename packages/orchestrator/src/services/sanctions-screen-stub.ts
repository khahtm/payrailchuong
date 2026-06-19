/**
 * Sanctions / recipient screening — STUB (PRD §4 non-goal: real KYC/KYB out of scope).
 * Clear boundary so a licensed-partner screening API can drop in later. v1 only blocks
 * an explicit demo denylist to prove the hook fires.
 */
export interface ScreenResult {
  ok: boolean;
  reason?: string;
}

const DEMO_DENYLIST = new Set<string>([
  "blocked@example.com",
  "0x000000000000000000000000000000000000dead",
]);

export function screenRecipient(recipientRef: string, recipientAddress?: string): ScreenResult {
  // BOUNDARY: replace with licensed-partner screening API in production.
  const ref = recipientRef.trim().toLowerCase();
  if (DEMO_DENYLIST.has(ref)) return { ok: false, reason: "denylist match (ref)" };
  if (recipientAddress && DEMO_DENYLIST.has(recipientAddress.toLowerCase())) {
    return { ok: false, reason: "denylist match (address)" };
  }
  return { ok: true };
}

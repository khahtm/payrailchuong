/**
 * USDC unit helpers — money is ALWAYS handled in base units (bigint), never floats.
 * USDC uses 6 decimals on Arc and every CCTP destination. Read decimals() onchain
 * when possible; this module is the canonical place for the off-chain assumption.
 */

export const USDC_DECIMALS = 6;
export const USDC_BASE = 10n ** BigInt(USDC_DECIMALS); // 1_000_000 base units = 1 USDC

/**
 * Parse a human dollar string ("12.50") into USDC base units (bigint).
 * Rejects more than USDC_DECIMALS fractional digits to avoid silent truncation.
 */
export function parseUsdc(amount: string): bigint {
  const trimmed = amount.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error(`Invalid USDC amount: "${amount}"`);
  }
  const [whole, frac = ""] = trimmed.split(".");
  if (frac.length > USDC_DECIMALS) {
    throw new Error(`USDC supports max ${USDC_DECIMALS} decimals, got "${amount}"`);
  }
  const padded = (frac + "0".repeat(USDC_DECIMALS)).slice(0, USDC_DECIMALS);
  return BigInt(whole) * USDC_BASE + BigInt(padded || "0");
}

/** Format USDC base units (bigint) back to a human string, e.g. 12500000n -> "12.50". */
export function formatUsdc(base: bigint): string {
  const negative = base < 0n;
  const abs = negative ? -base : base;
  const whole = abs / USDC_BASE;
  const frac = (abs % USDC_BASE).toString().padStart(USDC_DECIMALS, "0").replace(/0+$/, "");
  const body = frac.length > 0 ? `${whole}.${frac}` : `${whole}`;
  return negative ? `-${body}` : body;
}

/** Exact sum of base-unit amounts; no float drift possible. */
export function sumUsdc(amounts: bigint[]): bigint {
  return amounts.reduce((acc, a) => acc + a, 0n);
}

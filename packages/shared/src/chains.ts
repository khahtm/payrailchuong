/**
 * Chain registry — Arc is the settlement hub. Destination chains carry CCTP domains
 * for the cross-chain fan-out (M3). CCTP domains + USDC addresses MUST be verified
 * against Circle docs before wiring real routes (PRD §0, §13) — values here are the
 * PRD defaults and are marked unverified.
 */

export interface ChainConfig {
  key: string;
  displayName: string;
  chainId: number;
  /** CCTP domain. 0 = same-chain Arc release (no bridge). */
  cctpDomain: number;
  /** Native USDC ERC-20 address (read decimals() from here). */
  usdcAddress: `0x${string}`;
  explorerUrl: string;
  /** True once domain + USDC addr confirmed against Circle docs. */
  verified: boolean;
}

export const ARC_CHAIN_ID = 5042002;

export const ARC: ChainConfig = {
  key: "arc",
  displayName: "Arc",
  chainId: ARC_CHAIN_ID,
  cctpDomain: 0, // hub / same-chain release path
  usdcAddress: "0x3600000000000000000000000000000000000000",
  explorerUrl: "https://testnet.arcscan.app",
  verified: false,
};

/** Destination testnets for cross-chain fan-out. Domains are PRD placeholders. */
export const DESTINATIONS: Record<string, ChainConfig> = {
  "base-sepolia": {
    key: "base-sepolia",
    displayName: "Base Sepolia",
    chainId: 84532,
    cctpDomain: 6, // VERIFY against Circle docs
    usdcAddress: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    explorerUrl: "https://sepolia.basescan.org",
    verified: false,
  },
  "arbitrum-sepolia": {
    key: "arbitrum-sepolia",
    displayName: "Arbitrum Sepolia",
    chainId: 421614,
    cctpDomain: 3, // VERIFY against Circle docs
    usdcAddress: "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d",
    explorerUrl: "https://sepolia.arbiscan.io",
    verified: false,
  },
};

export type DestChainKey = "arc" | keyof typeof DESTINATIONS | (string & {});

export function resolveChain(key: string): ChainConfig {
  if (key === "arc") return ARC;
  const dest = DESTINATIONS[key];
  if (!dest) throw new Error(`Unknown destination chain: "${key}"`);
  return dest;
}

/** True if a line stays on Arc (same-chain release), false if it bridges out. */
export function isSameChain(destChainKey: string): boolean {
  return destChainKey === "arc";
}

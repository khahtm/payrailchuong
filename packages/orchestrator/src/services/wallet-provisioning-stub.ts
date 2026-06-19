/**
 * Embedded wallet provisioning — STUB for Circle Wallets (PRD §3.4, §4 non-goal).
 *
 * BOUNDARY: production wraps Circle Programmable/Embedded Wallets to create a
 * non-custodial wallet for a non-crypto recipient. The mock derives a deterministic
 * address from the recipient ref so a given payee always maps to the same wallet.
 * Swap for the real Circle Wallets SDK once an API key is available.
 */
import { keccak256, stringToHex, getAddress, type Address } from "viem";

export interface ProvisionedWallet {
  walletId: string;
  address: Address;
  provider: string;
}

export interface WalletProvisioningAdapter {
  provisionWallet(recipientRef: string): Promise<ProvisionedWallet>;
}

export class MockCircleWalletsAdapter implements WalletProvisioningAdapter {
  async provisionWallet(recipientRef: string): Promise<ProvisionedWallet> {
    // Deterministic mock address from the recipient ref (last 20 bytes of the hash).
    const hash = keccak256(stringToHex(`payrail-wallet:${recipientRef}`));
    const address = getAddress(("0x" + hash.slice(-40)) as Address);
    return { walletId: `mock-${hash.slice(2, 12)}`, address, provider: "circle-wallets (mock)" };
  }
}

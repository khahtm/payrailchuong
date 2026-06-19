// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {PayoutVault} from "../src/PayoutVault.sol";

/// @notice Deploys PayoutVault. Reads signer/relayer/expiry from env; falls back to
///         anvil default accounts so a fresh local deploy works with no config.
contract DeployPayoutVault is Script {
    function run() external {
        // Anvil default accounts: [1] signer, [2] relayer.
        address signer = vm.envOr("VAULT_SIGNER", 0x70997970C51812dc3A010C7d01b50e0d17dc79C8);
        address relayer = vm.envOr("VAULT_RELAYER", 0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC);
        uint256 expiryDays = vm.envOr("CLAIM_EXPIRY_DAYS", uint256(14));
        uint256 deployerPk =
            vm.envOr("TREASURY_PRIVATE_KEY", uint256(0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80));

        vm.startBroadcast(deployerPk);
        PayoutVault vault = new PayoutVault(signer, relayer, expiryDays * 1 days);
        vm.stopBroadcast();

        console2.log("PayoutVault deployed at:", address(vault));
        console2.log("  signer:", signer);
        console2.log("  relayer:", relayer);
        console2.log("  claimExpiry (days):", expiryDays);
    }
}

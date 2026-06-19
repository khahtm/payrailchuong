// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {PayoutVault} from "../src/PayoutVault.sol";

contract PayoutVaultTest is Test {
    PayoutVault vault;

    uint256 signerPk = 0xA11CE;
    uint256 wrongPk = 0xB0B;
    address signer;
    address relayer;
    address payer;
    address recipient;

    uint256 constant EXPIRY = 14 days;

    function setUp() public {
        signer = vm.addr(signerPk);
        relayer = makeAddr("relayer");
        payer = makeAddr("payer");
        recipient = makeAddr("recipient");
        vault = new PayoutVault(signer, relayer, EXPIRY);
        vm.deal(payer, type(uint128).max);
    }

    // --- helpers ---
    function _sign(uint256 pk, PayoutVault.ClaimVoucher memory v) internal view returns (bytes memory) {
        bytes32 digest = vault.hashVoucher(v);
        (uint8 vv, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, vv);
    }

    function _voucher(bytes32 lineId, uint256 amount, uint256 destDomain, uint256 deadline)
        internal
        view
        returns (PayoutVault.ClaimVoucher memory)
    {
        return PayoutVault.ClaimVoucher({
            lineId: lineId,
            recipient: recipient,
            amount: amount,
            destDomain: destDomain,
            deadline: deadline
        });
    }

    function _fundSingle(bytes32 batchId, bytes32 lineId, uint256 amount) internal {
        bytes32[] memory lineIds = new bytes32[](1);
        uint256[] memory amounts = new uint256[](1);
        lineIds[0] = lineId;
        amounts[0] = amount;
        vm.prank(payer);
        vault.fundBatch{value: amount}(batchId, lineIds, amounts);
    }

    // --- fundBatch ---
    function test_fundBatch_recordsLinesAndPayer() public {
        bytes32 batchId = keccak256("b1");
        bytes32 lineId = keccak256("l1");
        _fundSingle(batchId, lineId, 25_000_000);
        assertEq(vault.lineAmount(lineId), 25_000_000);
        assertEq(vault.batchPayer(batchId), payer);
        assertEq(vault.lineBatch(lineId), batchId);
    }

    function test_fundBatch_revertsOnSumMismatch() public {
        bytes32[] memory lineIds = new bytes32[](2);
        uint256[] memory amounts = new uint256[](2);
        lineIds[0] = keccak256("l1");
        lineIds[1] = keccak256("l2");
        amounts[0] = 10_000_000;
        amounts[1] = 5_000_000;
        vm.prank(payer);
        vm.expectRevert(PayoutVault.SumMismatch.selector);
        vault.fundBatch{value: 14_000_000}(keccak256("b1"), lineIds, amounts); // 1 short
    }

    function test_fundBatch_revertsOnDuplicateLine() public {
        bytes32 batchId = keccak256("b1");
        bytes32 lineId = keccak256("l1");
        _fundSingle(batchId, lineId, 10_000_000);
        vm.expectRevert(PayoutVault.DuplicateLine.selector);
        _fundSingle(keccak256("b2"), lineId, 10_000_000);
    }

    function test_fundBatch_revertsOnZeroAmount() public {
        bytes32[] memory lineIds = new bytes32[](1);
        uint256[] memory amounts = new uint256[](1);
        lineIds[0] = keccak256("l1");
        amounts[0] = 0;
        vm.prank(payer);
        vm.expectRevert(PayoutVault.ZeroAmount.selector);
        vault.fundBatch{value: 0}(keccak256("b1"), lineIds, amounts);
    }

    // --- claim (same-chain) ---
    function test_claim_releasesToRecipient() public {
        bytes32 batchId = keccak256("b1");
        bytes32 lineId = keccak256("l1");
        _fundSingle(batchId, lineId, 25_000_000);

        PayoutVault.ClaimVoucher memory v = _voucher(lineId, 25_000_000, 0, block.timestamp + 1 days);
        bytes memory sig = _sign(signerPk, v);

        uint256 before = recipient.balance;
        vault.claim(v, sig);
        assertEq(recipient.balance, before + 25_000_000);
        assertTrue(vault.claimed(lineId));
        assertEq(vault.lineAmount(lineId), 0);
    }

    function test_claim_crossChainRoutesToRelayer() public {
        bytes32 lineId = keccak256("l1");
        _fundSingle(keccak256("b1"), lineId, 30_000_000);
        PayoutVault.ClaimVoucher memory v = _voucher(lineId, 30_000_000, 6, block.timestamp + 1 days);
        bytes memory sig = _sign(signerPk, v);

        uint256 before = relayer.balance;
        vault.claim(v, sig);
        assertEq(relayer.balance, before + 30_000_000); // forwarded to relayer for bridge
    }

    function test_claim_revertsOnReplay() public {
        bytes32 lineId = keccak256("l1");
        _fundSingle(keccak256("b1"), lineId, 10_000_000);
        PayoutVault.ClaimVoucher memory v = _voucher(lineId, 10_000_000, 0, block.timestamp + 1 days);
        bytes memory sig = _sign(signerPk, v);
        vault.claim(v, sig);
        vm.expectRevert(PayoutVault.AlreadyClaimed.selector);
        vault.claim(v, sig);
    }

    function test_claim_revertsOnWrongSigner() public {
        bytes32 lineId = keccak256("l1");
        _fundSingle(keccak256("b1"), lineId, 10_000_000);
        PayoutVault.ClaimVoucher memory v = _voucher(lineId, 10_000_000, 0, block.timestamp + 1 days);
        bytes memory sig = _sign(wrongPk, v); // signed by non-signer
        vm.expectRevert(PayoutVault.BadSigner.selector);
        vault.claim(v, sig);
    }

    function test_claim_revertsOnExpiredVoucher() public {
        bytes32 lineId = keccak256("l1");
        _fundSingle(keccak256("b1"), lineId, 10_000_000);
        PayoutVault.ClaimVoucher memory v = _voucher(lineId, 10_000_000, 0, block.timestamp + 1 days);
        bytes memory sig = _sign(signerPk, v);
        vm.warp(block.timestamp + 2 days); // past deadline
        vm.expectRevert(PayoutVault.VoucherExpired.selector);
        vault.claim(v, sig);
    }

    function test_claim_revertsOnAmountMismatch() public {
        bytes32 lineId = keccak256("l1");
        _fundSingle(keccak256("b1"), lineId, 10_000_000);
        PayoutVault.ClaimVoucher memory v = _voucher(lineId, 9_000_000, 0, block.timestamp + 1 days);
        bytes memory sig = _sign(signerPk, v);
        vm.expectRevert(PayoutVault.AmountMismatch.selector);
        vault.claim(v, sig);
    }

    // --- refundExpired ---
    function test_refundExpired_returnsToPayerAfterExpiry() public {
        bytes32 batchId = keccak256("b1");
        bytes32 lineId = keccak256("l1");
        _fundSingle(batchId, lineId, 40_000_000);

        bytes32[] memory lineIds = new bytes32[](1);
        lineIds[0] = lineId;

        uint256 before = payer.balance;
        vm.warp(block.timestamp + EXPIRY + 1);
        vault.refundExpired(batchId, lineIds);
        assertEq(payer.balance, before + 40_000_000);
        assertTrue(vault.claimed(lineId)); // marked so it can't be claimed/refunded again
    }

    function test_refundExpired_revertsBeforeExpiry() public {
        bytes32 batchId = keccak256("b1");
        bytes32 lineId = keccak256("l1");
        _fundSingle(batchId, lineId, 40_000_000);
        bytes32[] memory lineIds = new bytes32[](1);
        lineIds[0] = lineId;
        vm.expectRevert(PayoutVault.NotExpiredYet.selector);
        vault.refundExpired(batchId, lineIds);
    }

    function test_refundExpired_skipsClaimedLines() public {
        bytes32 batchId = keccak256("b1");
        bytes32 claimedLine = keccak256("l1");
        bytes32 openLine = keccak256("l2");
        bytes32[] memory lineIds = new bytes32[](2);
        uint256[] memory amounts = new uint256[](2);
        lineIds[0] = claimedLine;
        lineIds[1] = openLine;
        amounts[0] = 10_000_000;
        amounts[1] = 20_000_000;
        vm.prank(payer);
        vault.fundBatch{value: 30_000_000}(batchId, lineIds, amounts);

        PayoutVault.ClaimVoucher memory v = _voucher(claimedLine, 10_000_000, 0, block.timestamp + 1 days);
        vault.claim(v, _sign(signerPk, v));

        uint256 before = payer.balance;
        vm.warp(block.timestamp + EXPIRY + 1);
        vault.refundExpired(batchId, lineIds);
        assertEq(payer.balance, before + 20_000_000); // only the open line refunded
    }

    // --- fuzz ---
    function testFuzz_claimReleasesExactAmount(uint96 amount, uint256 destDomain) public {
        amount = uint96(bound(amount, 1, 1e18));
        bytes32 lineId = keccak256("lf");
        _fundSingle(keccak256("bf"), lineId, amount);
        PayoutVault.ClaimVoucher memory v = _voucher(lineId, amount, destDomain, block.timestamp + 1 days);
        bytes memory sig = _sign(signerPk, v);
        address dest = destDomain == 0 ? recipient : relayer;
        uint256 before = dest.balance;
        vault.claim(v, sig);
        assertEq(dest.balance, before + amount);
    }

    function testFuzz_expiredVoucherAlwaysReverts(uint64 deadline, uint64 nowTs) public {
        vm.assume(nowTs > deadline);
        bytes32 lineId = keccak256("le");
        _fundSingle(keccak256("be"), lineId, 5_000_000);
        PayoutVault.ClaimVoucher memory v = _voucher(lineId, 5_000_000, 0, deadline);
        bytes memory sig = _sign(signerPk, v);
        vm.warp(nowTs);
        vm.expectRevert(PayoutVault.VoucherExpired.selector);
        vault.claim(v, sig);
    }
}

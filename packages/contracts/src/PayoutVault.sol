// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title PayoutVault
/// @notice Escrows a funded batch on Arc and releases native USDC per-recipient on a
///         valid server-signed EIP-712 claim voucher. Unclaimed lines refund to the payer
///         after the claim window. USDC is native on Arc, so funding arrives as msg.value
///         and releases are native value transfers (PRD §8). Cross-chain lines (destDomain
///         != 0) release to the relayer, which drives the CCTP/Bridge Kit burn-and-mint.
contract PayoutVault {
    // --- EIP-712 ---
    bytes32 private constant EIP712_DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 private constant CLAIM_VOUCHER_TYPEHASH =
        keccak256("ClaimVoucher(bytes32 lineId,address recipient,uint256 amount,uint256 destDomain,uint256 deadline)");

    struct ClaimVoucher {
        bytes32 lineId;
        address recipient;
        uint256 amount;
        uint256 destDomain; // CCTP domain for cross-chain; 0 = same-chain Arc
        uint256 deadline; // unix seconds
    }

    // --- Storage ---
    mapping(bytes32 => uint256) public lineAmount; // lineId -> amount (0 once released/refunded)
    mapping(bytes32 => bool) public claimed; // lineId -> claimed-or-refunded (replay guard)
    mapping(bytes32 => bytes32) public lineBatch; // lineId -> batchId
    mapping(bytes32 => address) public batchPayer; // batchId -> payer
    mapping(bytes32 => uint256) public batchFundedAt; // batchId -> funded timestamp

    address public owner;
    address public signer; // server voucher signer
    address public relayer; // gasless claim submitter / cross-chain bridge driver
    uint256 public immutable claimExpiry; // seconds after funding before refund allowed

    uint256 private _locked = 1; // minimal reentrancy guard

    // --- Events ---
    event BatchFunded(bytes32 indexed batchId, address indexed payer, uint256 total, uint256 lineCount);
    event Claimed(bytes32 indexed lineId, address indexed recipient, uint256 amount, uint256 destDomain);
    event Refunded(bytes32 indexed batchId, address indexed payer, uint256 total, uint256 lineCount);
    event SignerUpdated(address indexed signer);
    event RelayerUpdated(address indexed relayer);

    error NotOwner();
    error LengthMismatch();
    error BatchAlreadyFunded();
    error DuplicateLine();
    error ZeroAmount();
    error SumMismatch();
    error AlreadyClaimed();
    error VoucherExpired();
    error AmountMismatch();
    error BadSigner();
    error NotExpiredYet();
    error UnknownBatch();
    error WrongBatch();
    error TransferFailed();
    error Reentrancy();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier nonReentrant() {
        if (_locked != 1) revert Reentrancy();
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor(address _signer, address _relayer, uint256 _claimExpirySeconds) {
        owner = msg.sender;
        signer = _signer;
        relayer = _relayer;
        claimExpiry = _claimExpirySeconds;
    }

    // --- Admin ---
    function setSigner(address _signer) external onlyOwner {
        signer = _signer;
        emit SignerUpdated(_signer);
    }

    function setRelayer(address _relayer) external onlyOwner {
        relayer = _relayer;
        emit RelayerUpdated(_relayer);
    }

    // --- Funding ---
    /// @notice Fund a batch in one action. sum(amounts) must equal msg.value (native USDC).
    function fundBatch(bytes32 batchId, bytes32[] calldata lineIds, uint256[] calldata amounts)
        external
        payable
    {
        if (lineIds.length != amounts.length) revert LengthMismatch();
        if (batchPayer[batchId] != address(0)) revert BatchAlreadyFunded();

        uint256 sum;
        for (uint256 i; i < lineIds.length; ++i) {
            bytes32 lineId = lineIds[i];
            uint256 amount = amounts[i];
            if (amount == 0) revert ZeroAmount();
            if (lineAmount[lineId] != 0 || lineBatch[lineId] != bytes32(0)) revert DuplicateLine();
            lineAmount[lineId] = amount;
            lineBatch[lineId] = batchId;
            sum += amount;
        }
        if (sum != msg.value) revert SumMismatch();

        batchPayer[batchId] = msg.sender;
        batchFundedAt[batchId] = block.timestamp;
        emit BatchFunded(batchId, msg.sender, msg.value, lineIds.length);
    }

    // --- Claim ---
    /// @notice Release a line to its recipient given a valid server-signed voucher.
    ///         Anyone may submit (the relayer does, sponsoring gas); the voucher binds
    ///         recipient + amount + deadline, and claimed[lineId] blocks replay.
    function claim(ClaimVoucher calldata v, bytes calldata sig) external nonReentrant {
        if (claimed[v.lineId]) revert AlreadyClaimed();
        if (block.timestamp > v.deadline) revert VoucherExpired();
        if (lineAmount[v.lineId] != v.amount) revert AmountMismatch();
        if (_recoverSigner(v, sig) != signer) revert BadSigner();

        // checks-effects-interactions
        claimed[v.lineId] = true;
        lineAmount[v.lineId] = 0;

        // destDomain 0 = same-chain: pay recipient directly.
        // destDomain != 0 = cross-chain: forward to relayer, which drives the bridge to v.recipient.
        address payTo = v.destDomain == 0 ? v.recipient : relayer;
        _sendNative(payTo, v.amount);

        emit Claimed(v.lineId, v.recipient, v.amount, v.destDomain);
    }

    // --- Refund ---
    /// @notice Refund unclaimed lines of an expired batch back to the payer.
    function refundExpired(bytes32 batchId, bytes32[] calldata lineIds) external nonReentrant {
        address payer = batchPayer[batchId];
        if (payer == address(0)) revert UnknownBatch();
        if (block.timestamp <= batchFundedAt[batchId] + claimExpiry) revert NotExpiredYet();

        uint256 total;
        uint256 count;
        for (uint256 i; i < lineIds.length; ++i) {
            bytes32 lineId = lineIds[i];
            if (lineBatch[lineId] != batchId) revert WrongBatch();
            if (claimed[lineId]) continue; // already claimed or refunded — skip
            uint256 amount = lineAmount[lineId];
            if (amount == 0) continue;
            claimed[lineId] = true; // mark to block claim + double-refund
            lineAmount[lineId] = 0;
            total += amount;
            ++count;
        }
        if (total > 0) _sendNative(payer, total);
        emit Refunded(batchId, payer, total, count);
    }

    // --- Views ---
    function domainSeparator() public view returns (bytes32) {
        return keccak256(
            abi.encode(
                EIP712_DOMAIN_TYPEHASH,
                keccak256(bytes("PayRail")),
                keccak256(bytes("1")),
                block.chainid,
                address(this)
            )
        );
    }

    function hashVoucher(ClaimVoucher calldata v) public view returns (bytes32) {
        bytes32 structHash = keccak256(
            abi.encode(CLAIM_VOUCHER_TYPEHASH, v.lineId, v.recipient, v.amount, v.destDomain, v.deadline)
        );
        return keccak256(abi.encodePacked("\x19\x01", domainSeparator(), structHash));
    }

    // --- Internal ---
    function _recoverSigner(ClaimVoucher calldata v, bytes calldata sig) internal view returns (address) {
        if (sig.length != 65) return address(0);
        bytes32 r;
        bytes32 s;
        uint8 vv;
        assembly {
            r := calldataload(sig.offset)
            s := calldataload(add(sig.offset, 32))
            vv := byte(0, calldataload(add(sig.offset, 64)))
        }
        if (vv < 27) vv += 27;
        return ecrecover(hashVoucher(v), vv, r, s);
    }

    function _sendNative(address to, uint256 amount) internal {
        (bool ok,) = payable(to).call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}

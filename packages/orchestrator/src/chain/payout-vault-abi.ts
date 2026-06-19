/** Minimal PayoutVault ABI used by the orchestrator (must match PayoutVault.sol). */
export const payoutVaultAbi = [
  {
    type: "constructor",
    inputs: [
      { name: "_signer", type: "address" },
      { name: "_relayer", type: "address" },
      { name: "_claimExpirySeconds", type: "uint256" },
    ],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "fundBatch",
    stateMutability: "payable",
    inputs: [
      { name: "batchId", type: "bytes32" },
      { name: "lineIds", type: "bytes32[]" },
      { name: "amounts", type: "uint256[]" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "claim",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "v",
        type: "tuple",
        components: [
          { name: "lineId", type: "bytes32" },
          { name: "recipient", type: "address" },
          { name: "amount", type: "uint256" },
          { name: "destDomain", type: "uint256" },
          { name: "deadline", type: "uint256" },
        ],
      },
      { name: "sig", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "refundExpired",
    stateMutability: "nonpayable",
    inputs: [
      { name: "batchId", type: "bytes32" },
      { name: "lineIds", type: "bytes32[]" },
    ],
    outputs: [],
  },
  { type: "function", name: "lineAmount", stateMutability: "view", inputs: [{ name: "", type: "bytes32" }], outputs: [{ name: "", type: "uint256" }] },
  { type: "function", name: "claimed", stateMutability: "view", inputs: [{ name: "", type: "bytes32" }], outputs: [{ name: "", type: "bool" }] },
  { type: "function", name: "batchPayer", stateMutability: "view", inputs: [{ name: "", type: "bytes32" }], outputs: [{ name: "", type: "address" }] },
  { type: "function", name: "signer", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "address" }] },
  { type: "function", name: "relayer", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "address" }] },
  {
    type: "event",
    name: "BatchFunded",
    inputs: [
      { name: "batchId", type: "bytes32", indexed: true },
      { name: "payer", type: "address", indexed: true },
      { name: "total", type: "uint256", indexed: false },
      { name: "lineCount", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "Claimed",
    inputs: [
      { name: "lineId", type: "bytes32", indexed: true },
      { name: "recipient", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
      { name: "destDomain", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "Refunded",
    inputs: [
      { name: "batchId", type: "bytes32", indexed: true },
      { name: "payer", type: "address", indexed: true },
      { name: "total", type: "uint256", indexed: false },
      { name: "lineCount", type: "uint256", indexed: false },
    ],
  },
] as const;

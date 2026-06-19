import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseUsdc,
  formatUsdc,
  sumUsdc,
  USDC_BASE,
  toBytes32Id,
  signClaimVoucher,
  recoverVoucherSigner,
  type ClaimVoucher,
} from "../src/index.js";
import { privateKeyToAccount } from "viem/accounts";

test("parseUsdc handles whole + fractional, base units", () => {
  assert.equal(parseUsdc("1"), USDC_BASE);
  assert.equal(parseUsdc("12.50"), 12_500_000n);
  assert.equal(parseUsdc("0.000001"), 1n);
});

test("parseUsdc rejects over-precision and junk", () => {
  assert.throws(() => parseUsdc("1.0000001"));
  assert.throws(() => parseUsdc("abc"));
});

test("formatUsdc is inverse of parseUsdc for canonical strings", () => {
  for (const s of ["0", "1", "12.5", "0.000001", "1000000.123456"]) {
    assert.equal(formatUsdc(parseUsdc(s)), s);
  }
});

test("sumUsdc is exact (no float drift)", () => {
  const amts = [parseUsdc("0.1"), parseUsdc("0.2"), parseUsdc("0.3")];
  assert.equal(sumUsdc(amts), parseUsdc("0.6"));
});

test("toBytes32Id is deterministic 32-byte hex", () => {
  const a = toBytes32Id("batch-1");
  assert.match(a, /^0x[0-9a-f]{64}$/);
  assert.equal(a, toBytes32Id("batch-1"));
  assert.notEqual(a, toBytes32Id("batch-2"));
});

test("claim voucher signs and recovers the signer", async () => {
  const signerKey = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";
  const signer = privateKeyToAccount(signerKey).address;
  const vault = "0x5FbDB2315678afecb367f032d93F642f64180aa3" as const;
  const voucher: ClaimVoucher = {
    lineId: toBytes32Id("line-1"),
    recipient: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
    amount: 25_000_000n,
    destDomain: 0n,
    deadline: 9_999_999_999n,
  };
  const sig = await signClaimVoucher(voucher, signerKey, vault);
  const recovered = await recoverVoucherSigner(voucher, sig, vault);
  assert.equal(recovered.toLowerCase(), signer.toLowerCase());
});

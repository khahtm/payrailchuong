/** Thin client for the orchestrator HTTP API (used by the dashboard + claim page). */
export const ORCHESTRATOR_URL =
  process.env.NEXT_PUBLIC_ORCHESTRATOR_URL || "http://localhost:8787";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  // Only set JSON content-type when a body is present — Fastify rejects an empty
  // body sent with content-type: application/json (400). Affects no-body POSTs.
  const headers = init?.body != null ? { "content-type": "application/json" } : undefined;
  const res = await fetch(`${ORCHESTRATOR_URL}${path}`, { headers, ...init });
  if (!res.ok) throw new Error(`${init?.method ?? "GET"} ${path} -> ${res.status}`);
  return res.json() as Promise<T>;
}

export interface ClaimResolution {
  lineId: string;
  recipientRef: string;
  amount: string;
  destChain: string;
  destChainName: string;
  status: string;
  needsWallet: boolean;
}

export const api = {
  resolveClaim: (lineId: string) => req<ClaimResolution>(`/claim/${lineId}`),
  provisionWallet: (lineId: string) =>
    req<{ address: string; provider: string; alreadyHad: boolean }>(`/claim/${lineId}/provision`, { method: "POST" }),
  executeClaim: (lineId: string) =>
    req<{ txHash: string; status: string }>(`/claim/${lineId}/execute`, { method: "POST" }),
  offramp: (lineId: string, localCurrency = "VND") =>
    req<{ ref: string; partner: string; note: string }>(`/claim/${lineId}/offramp`, {
      method: "POST",
      body: JSON.stringify({ localCurrency }),
    }),
  listBatches: () => req<any[]>(`/batches`),
  getBatch: (id: string) => req<{ batch: any; lines: any[] }>(`/batches/${id}`),
  createBatch: (input: unknown) => req<{ batch: any; lines: any[] }>(`/batches`, { method: "POST", body: JSON.stringify(input) }),
  fundBatch: (id: string) => req<{ txHash: string }>(`/batches/${id}/fund`, { method: "POST" }),
  issueVouchers: (id: string) => req<any[]>(`/batches/${id}/vouchers`, { method: "POST" }),
  reconcile: (id: string) => req<any>(`/batches/${id}/reconcile`),
};

/** USDC base units (string) -> human dollars. */
export function fmtUsdc(base: string): string {
  const n = BigInt(base);
  const whole = n / 1_000_000n;
  const frac = (n % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

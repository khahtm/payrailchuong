"use client";

/**
 * Payer dashboard (M5) — create a demo batch, fund once, then "Pay all" and watch
 * each line move pending -> claimed/settled across chains live, with status chips.
 * Styled with the shared editorial design system.
 */
import { useEffect, useState, useCallback } from "react";
import { api, fmtUsdc, ORCHESTRATOR_URL } from "../../lib/orchestrator-api";
import { SiteHeader } from "../components/site-header";

const DEMO_RECIPIENTS = [
  { ref: "seller@shopvn.com", chain: "arc", amount: "10.00", addr: "0x90F79bf6EB2c4f870365E785982E1f101E93b906" },
  { ref: "creator@studio.io", chain: "arc", amount: "20.00", addr: "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65" },
  { ref: "dev@contractor.dev", chain: "arc", amount: "30.00", addr: "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc" },
  { ref: "artist@base.art", chain: "base-sepolia", amount: "40.00", addr: "0x976EA74026E726554dB657fA54763abd0C3a0aa9" },
  { ref: "dao@arbitrum.org", chain: "arbitrum-sepolia", amount: "50.00", addr: "0x14dC79964da2C08b23698B3D3cc7Ca32193d9955" },
];

const STATUS_COLOR: Record<string, string> = {
  pending: "#7e988c", routing: "#d8c08a", claimable: "#6cb6e0",
  claimed: "#2bd4a0", settled: "#2bd4a0", failed: "#ff6b6b", "expired-refunded": "#b08aff",
};

export default function Dashboard() {
  const [batchId, setBatchId] = useState<string | null>(null);
  const [batch, setBatch] = useState<any>(null);
  const [lines, setLines] = useState<any[]>([]);
  const [busy, setBusy] = useState<string>("");
  const [err, setErr] = useState<string>("");

  const refresh = useCallback(async (id: string) => {
    const { batch, lines } = await api.getBatch(id);
    setBatch(batch);
    setLines([...lines].sort((a, b) => Number(a.amount) - Number(b.amount)));
  }, []);

  useEffect(() => {
    if (!batchId) return;
    const t = setInterval(() => refresh(batchId).catch(() => {}), 800);
    return () => clearInterval(t);
  }, [batchId, refresh]);

  async function guard(label: string, fn: () => Promise<void>) {
    setErr("");
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy("");
    }
  }

  const createDemo = () =>
    guard("Creating batch…", async () => {
      const { batch } = await api.createBatch({
        payer: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
        feeBps: 50,
        lines: DEMO_RECIPIENTS.map((r) => ({ recipientRef: r.ref, destChain: r.chain, amount: r.amount, recipientAddress: r.addr })),
      });
      setBatchId(batch.id);
      await refresh(batch.id);
    });

  const status: string | undefined = batch?.status;
  const isDraft = status === "draft";
  const isFunded = status === "funded" || status === "completed";

  const fund = () =>
    batchId && isDraft && guard("Funding once on Arc…", () => api.fundBatch(batchId).then(() => refresh(batchId)));

  const payAll = () =>
    batchId &&
    isFunded &&
    guard("Paying all — fan-out across chains…", async () => {
      // only claim lines that haven't settled/claimed yet (avoid AlreadyClaimed reverts)
      const open = lines.filter((l) => !["settled", "claimed"].includes(l.status));
      await Promise.allSettled(open.map((l) => api.executeClaim(l.id)));
      await refresh(batchId);
    });

  const total = lines.reduce((s, l) => s + BigInt(l.amount || 0), 0n);
  const settled = lines.filter((l) => l.status === "settled").length;

  return (
    <div className="app-page">
      <SiteHeader />
      <main className="container" style={{ paddingTop: "2.5rem" }}>
        <p className="eyebrow">Payer dashboard</p>
        <h1 style={{ fontSize: "clamp(2rem,4vw,3rem)", margin: "0.8rem 0 0.4rem" }}>Fund once. Pay everyone.</h1>
        <p className="muted" style={{ fontSize: "0.85rem" }}>
          Orchestrator <code>{ORCHESTRATOR_URL}</code>
        </p>

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", margin: "1.8rem 0 0.4rem" }}>
          <button onClick={createDemo} className="btn-ghost">New demo batch</button>
          <button onClick={fund} disabled={!isDraft} className="btn-ghost" style={{ opacity: isDraft ? 1 : 0.45 }}>
            {isFunded ? "Funded ✓" : "Fund once"}
          </button>
          <button onClick={payAll} disabled={!isFunded} className="btn-primary" style={{ opacity: isFunded ? 1 : 0.45 }}>Pay all ▸</button>
        </div>
        <div style={{ minHeight: 24 }}>
          {busy && <span style={{ color: "var(--accent)", fontSize: "0.9rem" }}>{busy}</span>}
          {err && <span style={{ color: "#ff6b6b", fontSize: "0.85rem" }}>⚠ {err} — is the orchestrator + anvil running?</span>}
        </div>

        {batch && (
          <>
            <div style={{ display: "flex", gap: "2rem", flexWrap: "wrap", alignItems: "baseline", margin: "1rem 0 1.4rem" }}>
              <div><div className="stat-num" style={{ fontSize: "1.8rem" }}>${fmtUsdc(total.toString())}</div><div className="muted" style={{ fontSize: "0.8rem" }}>batch total</div></div>
              <div><div className="stat-num" style={{ fontSize: "1.8rem" }}>${fmtUsdc(batch.feeAmount)}</div><div className="muted" style={{ fontSize: "0.8rem" }}>fee</div></div>
              <div><div className="stat-num" style={{ fontSize: "1.8rem", color: "var(--accent)" }}>{settled}/{lines.length}</div><div className="muted" style={{ fontSize: "0.8rem" }}>settled</div></div>
            </div>

            <div className="panel" style={{ overflow: "hidden" }}>
              <table className="ledger">
                <thead>
                  <tr><th>Recipient</th><th>Chain</th><th>Amount</th><th>Status</th><th>Tx</th></tr>
                </thead>
                <tbody>
                  {lines.map((l) => {
                    const c = STATUS_COLOR[l.status] ?? "#fff";
                    const tx = l.destTxHash || l.claimTxHash;
                    return (
                      <tr key={l.id}>
                        <td>{l.recipientRef}</td>
                        <td className="muted">{l.destChain}</td>
                        <td className="tnum" style={{ fontWeight: 600 }}>${fmtUsdc(l.amount)}</td>
                        <td>
                          <span className={l.status === "settled" ? "chip chip--done" : "chip"} style={l.status === "settled" ? undefined : { color: c }}>
                            {l.status !== "settled" && <span className="chip-dot" />}
                            {l.status}
                            {l.bridgeStage && l.status !== "settled" ? ` · ${l.bridgeStage}` : ""}
                          </span>
                        </td>
                        <td className="muted tnum" style={{ fontSize: "0.8rem" }}>{tx ? `${tx.slice(0, 12)}…` : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

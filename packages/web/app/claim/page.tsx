"use client";

/**
 * Recipient claim page (M4) — open link -> provision embedded wallet if needed
 * (mock Circle Wallets) -> gasless claim -> success -> optional off-ramp via a
 * licensed partner (mock). Reads ?lineId=<appLineId>. Shared editorial design system.
 */
import { useEffect, useState } from "react";
import { api, fmtUsdc, type ClaimResolution } from "../../lib/orchestrator-api";
import { SiteHeader } from "../components/site-header";

type Phase = "loading" | "ready" | "claiming" | "done" | "error";

export default function ClaimPage() {
  const [lineId, setLineId] = useState<string | null>(null);
  const [info, setInfo] = useState<ClaimResolution | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [steps, setSteps] = useState<string[]>([]);
  const [wallet, setWallet] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [offramp, setOfframp] = useState<{ ref: string; note: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("lineId");
    setLineId(id);
    if (!id) {
      setPhase("error");
      setError("No claim id in link. Open a link like /claim?lineId=…");
      return;
    }
    api
      .resolveClaim(id)
      .then((r) => {
        setInfo(r);
        setPhase(r.status === "settled" ? "done" : "ready");
      })
      .catch((e) => {
        setPhase("error");
        setError(String(e));
      });
  }, []);

  async function claim() {
    if (!lineId || !info) return;
    setPhase("claiming");
    setSteps([]);
    try {
      if (info.needsWallet) {
        setSteps((s) => [...s, "Setting up your wallet — no crypto needed…"]);
        const w = await api.provisionWallet(lineId);
        setWallet(w.address);
        setSteps((s) => [...s, `Wallet ready · ${w.address.slice(0, 10)}…`]);
      }
      setSteps((s) => [...s, "Claiming your USDC — gas sponsored, $0 to you…"]);
      const res = await api.executeClaim(lineId);
      setTxHash(res.txHash);
      setSteps((s) => [...s, "Delivered."]);
      setPhase("done");
    } catch (e) {
      setPhase("error");
      setError(String(e));
    }
  }

  async function cashOut() {
    if (!lineId) return;
    const r = await api.offramp(lineId, "VND");
    setOfframp(r);
  }

  return (
    <div className="app-page">
      <SiteHeader />
      <main className="container" style={{ maxWidth: 540, paddingTop: "3rem" }}>
        <p className="eyebrow">Claim payment</p>

        {phase === "loading" && <p className="muted" style={{ marginTop: "1rem" }}>Loading…</p>}

        {phase === "error" && (
          <div className="panel" style={{ padding: "1.6rem", marginTop: "1.2rem" }}>
            <p style={{ color: "#ff6b6b", marginTop: 0 }}>{error}</p>
            <p className="muted" style={{ fontSize: "0.85rem", marginBottom: 0 }}>
              Make sure the orchestrator is running (<code>pnpm orchestrator</code>) and the link is valid.
            </p>
          </div>
        )}

        {info && phase !== "error" && (
          <div className="panel" style={{ padding: "1.8rem", marginTop: "1.2rem" }}>
            <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>You&apos;ve been paid</p>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, margin: "0.3rem 0 0.2rem" }}>
              <span className="stat-num">${fmtUsdc(info.amount)}</span>
              <span className="muted" style={{ fontSize: "0.95rem" }}>USDC</span>
            </div>
            <p className="muted" style={{ fontSize: "0.9rem", marginTop: 0 }}>
              to {info.recipientRef} · on {info.destChainName}
            </p>

            {steps.length > 0 && (
              <ul style={{ fontSize: "0.9rem", color: "var(--fg-soft)", paddingLeft: 18, lineHeight: 1.9 }}>
                {steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            )}

            {phase === "ready" && (
              <button onClick={claim} className="btn-primary" style={{ width: "100%", justifyContent: "center", marginTop: 14 }}>
                {info.needsWallet ? "Set up wallet & claim" : "Claim now"}
              </button>
            )}
            {phase === "claiming" && (
              <button className="btn-primary" disabled style={{ width: "100%", justifyContent: "center", marginTop: 14, opacity: 0.6 }}>
                Working…
              </button>
            )}

            {phase === "done" && (
              <div style={{ marginTop: 6 }}>
                <p style={{ color: "var(--accent)", fontWeight: 600 }}>✓ Claimed — no gas, no wallet juggling.</p>
                {wallet && <p className="muted tnum" style={{ fontSize: "0.78rem" }}>Wallet {wallet}</p>}
                {txHash && <p className="muted tnum" style={{ fontSize: "0.78rem" }}>Tx {txHash.slice(0, 22)}…</p>}

                <div className="divider-row" style={{ marginTop: "1.4rem" }}>
                  <p style={{ fontSize: "0.95rem", margin: "0 0 10px" }}>Prefer local currency?</p>
                  {!offramp ? (
                    <button onClick={cashOut} className="btn-ghost" style={{ width: "100%", justifyContent: "center" }}>
                      Cash out via licensed partner
                    </button>
                  ) : (
                    <div style={{ fontSize: "0.85rem", color: "var(--muted)" }}>
                      <p style={{ color: "var(--fg)", margin: "0 0 4px" }}>Handed off · ref {offramp.ref}</p>
                      <p style={{ margin: 0 }}>{offramp.note}</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

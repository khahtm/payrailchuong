/**
 * Landing page (PRD §9) — editorial-institutional fintech. Split hero, serif display,
 * staggered load reveals, spacing-led sections (no equal-card slop), stat row for Why Arc.
 */
import { SiteHeader } from "./components/site-header";
import { FanOutVisual } from "./components/fan-out-visual";
import { AccessRequestForm } from "./components/access-request-form";

const delay = (s: number) => ({ animationDelay: `${s}s` } as React.CSSProperties);

export default function Home() {
  return (
    <>
      <SiteHeader />

      {/* Hero */}
      <section className="container" style={{ padding: "clamp(3rem,7vw,6rem) 1.5rem clamp(3rem,6vw,5rem)" }}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.15fr) minmax(0,0.85fr)", gap: "clamp(2rem,5vw,4rem)", alignItems: "center" }}>
          <div>
            <p className="eyebrow reveal" style={delay(0)}>Built on Circle&apos;s Arc</p>
            <h1 className="reveal" style={{ ...delay(0.08), margin: "1.1rem 0" }}>
              Pay anyone, anywhere — dollars that <span className="serif-italic">land in seconds</span>.
            </h1>
            <p className="lead reveal" style={delay(0.16)}>
              Fund a batch once in USDC on Arc. Recipients across multiple chains claim gasless from a link —
              no wallet, no gas, no token juggling. Cash out to local currency through licensed partners.
            </p>
            <div className="reveal" style={{ ...delay(0.24), display: "flex", gap: 14, marginTop: 30, flexWrap: "wrap" }}>
              <a href="#access" className="btn-primary">Request access</a>
              <a href="#how" className="btn-ghost">See how it works</a>
            </div>
            <p className="reveal muted" style={{ ...delay(0.32), marginTop: 28, fontSize: "0.85rem", letterSpacing: "0.04em" }}>
              USDC-native settlement · CCTP V2 burn-and-mint · gasless claims
            </p>
          </div>

          <div className="panel reveal" style={{ ...delay(0.2), padding: "1.4rem" }}>
            <PayoutPreview />
          </div>
        </div>
      </section>

      {/* Problem */}
      <section className="section">
        <div className="container" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: "clamp(2rem,5vw,4rem)" }}>
          <div>
            <p className="eyebrow">The problem</p>
            <h2 style={{ marginTop: "1rem" }}>Cross-border payouts are slow, costly, and fragmented.</h2>
          </div>
          <div>
            <p className="muted" style={{ marginTop: "0.5rem" }}>
              Paying contractors, sellers, and creators — especially into Southeast Asia — means days of waiting,
              FX and wire fees stacked on top, and rails that don&apos;t talk to each other. Recipients aren&apos;t
              crypto-native; they just want dollars that arrive fast and convert to local currency.
            </p>
            <div style={{ display: "flex", gap: "2.5rem", marginTop: "2rem", flexWrap: "wrap" }}>
              {[["3–5 days", "typical settlement"], ["3–7%", "lost to FX + fees"], ["N chains", "no single rail"]].map(([n, l]) => (
                <div key={l}>
                  <div className="stat-num" style={{ fontSize: "2rem" }}>{n}</div>
                  <div className="muted" style={{ fontSize: "0.85rem" }}>{l}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="section" id="how">
        <div className="container">
          <p className="eyebrow">How it works</p>
          <h2 style={{ marginTop: "1rem", maxWidth: "18ch" }}>One funding action. Many destinations. Zero recipient gas.</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: "2.5rem", margin: "3rem 0" }}>
            {[
              ["01", "Upload a batch", "Define recipients, amounts, and destination chains — by email, phone, or wallet address."],
              ["02", "Fund once on Arc", "A single USDC deposit escrows the whole batch. USDC is the native gas token on Arc."],
              ["03", "Recipients claim", "Each gets a link, claims gasless on their chain, or cashes out via a licensed partner."],
            ].map(([num, title, body]) => (
              <div key={num} style={{ borderTop: "1px solid var(--line)", paddingTop: "1.2rem" }}>
                <div className="stat-num" style={{ color: "var(--accent)", fontSize: "2.2rem" }}>{num}</div>
                <h3 style={{ fontSize: "1.25rem", margin: "0.6rem 0 0.5rem", fontFamily: "var(--font-body)", fontWeight: 600 }}>{title}</h3>
                <p className="muted" style={{ fontSize: "0.95rem", margin: 0 }}>{body}</p>
              </div>
            ))}
          </div>
          <div className="panel" style={{ padding: "clamp(1.5rem,4vw,2.5rem)" }}><FanOutVisual /></div>
        </div>
      </section>

      {/* Trust & compliance */}
      <section className="section" id="trust">
        <div className="container" style={{ display: "grid", gridTemplateColumns: "minmax(0,0.9fr) minmax(0,1.1fr)", gap: "clamp(2rem,5vw,4rem)" }}>
          <div>
            <p className="eyebrow">Trust &amp; compliance</p>
            <h2 style={{ marginTop: "1rem" }}>A pure USDC orchestration layer.</h2>
            <p className="muted" style={{ marginTop: "1rem", maxWidth: "34ch" }}>
              Fiat never touches PayRail. Conversion and local trust stay with licensed partners — by design.
            </p>
          </div>
          <div>
            {[
              ["Circle&apos;s Arc + CCTP V2", "Native USDC, burn-and-mint across chains. No wrapped tokens, no liquidity pools."],
              ["Off-ramp via licensed partners", "PayRail never custodies or converts fiat. Conversion runs through licensed local entities."],
              ["Association-anchored distribution", "Trust into Southeast Asia comes from partner and association networks — not around them."],
            ].map(([t, b], i) => (
              <div key={i} className="divider-row" style={i === 0 ? { borderTop: "none", paddingTop: 0 } : undefined}>
                <h3 style={{ fontSize: "1.1rem", fontFamily: "var(--font-body)", fontWeight: 600, marginBottom: 6 }} dangerouslySetInnerHTML={{ __html: t }} />
                <p className="muted" style={{ margin: 0, fontSize: "0.95rem" }}>{b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Use cases */}
      <section className="section" id="use-cases">
        <div className="container">
          <p className="eyebrow">Use cases</p>
          <h2 style={{ marginTop: "1rem" }}>Built for whoever pays many people at once.</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: "2rem", marginTop: "2.5rem" }}>
            {[
              ["Platforms", "Pay sellers and creators on schedule, across borders, without per-payee gas."],
              ["Organizations", "Pay Southeast-Asia contractors in dollars that convert to local currency, fast."],
              ["Communities & DAOs", "Distribute to contributors on whichever chain they already use."],
            ].map(([t, b]) => (
              <div key={t} style={{ borderTop: "2px solid var(--accent-deep)", paddingTop: "1.1rem" }}>
                <h3 style={{ fontSize: "1.2rem", fontFamily: "var(--font-body)", fontWeight: 600, marginBottom: 8 }}>{t}</h3>
                <p className="muted" style={{ margin: 0, fontSize: "0.95rem" }}>{b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why Arc */}
      <section className="section">
        <div className="container">
          <p className="eyebrow">Why Arc</p>
          <h2 style={{ marginTop: "1rem", maxWidth: "20ch" }}>One asset. Sub-second finality. Predictable dollar fees.</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: "2rem", marginTop: "2.5rem" }}>
            {[
              ["< 1s", "settlement finality"],
              ["1 asset", "recipients hold only USDC"],
              ["$ fees", "denominated in dollars"],
            ].map(([n, l]) => (
              <div key={l}>
                <div className="stat-num">{n}</div>
                <div className="muted" style={{ marginTop: 4 }}>{l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="section" id="access">
        <div className="container">
          <p className="eyebrow">Get started</p>
          <h2 style={{ marginTop: "1rem" }}>Request access.</h2>
          <p className="muted" style={{ maxWidth: "44ch", margin: "1rem 0 1.8rem" }}>
            We&apos;re onboarding platforms and organizations paying across Southeast Asia. Leave your email and
            we&apos;ll set up a demo.
          </p>
          <AccessRequestForm />
          <footer style={{ marginTop: "4.5rem", paddingTop: "1.5rem", borderTop: "1px solid var(--line-soft)", color: "var(--muted)", fontSize: "0.85rem", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
            <span>© PayRail — orchestration on Arc. Off-ramp via licensed partners.</span>
            <span><a href="/dashboard">Dashboard</a> · <a href="/claim">Claim demo</a></span>
          </footer>
        </div>
      </section>
    </>
  );
}

/** Mini money-shot for the hero: a funded batch with lines settling across chains. */
function PayoutPreview() {
  const rows = [
    ["seller@shopvn.com", "Arc", "$10", true],
    ["creator@studio.io", "Base", "$40", true],
    ["dao@arbitrum.org", "Arbitrum", "$50", false],
  ] as const;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <span style={{ fontFamily: "var(--font-display)", fontWeight: 600, fontSize: "1.05rem" }}>Batch · funded once</span>
        <span style={{ color: "var(--accent)", fontSize: "0.8rem", fontWeight: 600 }}>$100 USDC</span>
      </div>
      {rows.map(([who, chain, amt, settled]) => (
        <div key={who} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0.7rem 0", borderTop: "1px solid var(--line-soft)" }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: "0.9rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{who}</div>
            <div className="muted" style={{ fontSize: "0.75rem" }}>{chain}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{amt}</span>
            <span style={{ fontSize: "0.72rem", fontWeight: 600, padding: "0.2rem 0.55rem", borderRadius: 999, color: settled ? "var(--accent-ink)" : "var(--muted)", background: settled ? "var(--accent)" : "transparent", border: settled ? "none" : "1px solid var(--line)" }}>
              {settled ? "settled" : "claiming"}
            </span>
          </div>
        </div>
      ))}
      <p className="muted" style={{ fontSize: "0.75rem", marginTop: "1rem", marginBottom: 0 }}>Recipients claim gasless — $0 gas to them.</p>
    </div>
  );
}

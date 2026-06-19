"use client";

/** Access-request form — stub submit (PRD §9.7). No backend; logs + shows success. */
import { useState } from "react";

export function AccessRequestForm() {
  const [done, setDone] = useState(false);
  const [email, setEmail] = useState("");

  if (done) {
    return (
      <p style={{ color: "var(--accent)", fontWeight: 600, fontSize: "1.05rem" }}>
        ✓ Thanks — we&apos;ll reach out at {email}.
      </p>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        // BOUNDARY: wire to CRM / waitlist in production.
        setDone(true);
      }}
      style={{ display: "flex", gap: 10, flexWrap: "wrap", maxWidth: 480 }}
    >
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@company.com"
        style={{
          flex: 1,
          minWidth: 240,
          padding: "0.95rem 1.1rem",
          borderRadius: 999,
          background: "var(--surface)",
          border: "1px solid var(--line)",
          color: "var(--fg)",
          fontSize: 16,
          fontFamily: "var(--font-body)",
          outline: "none",
        }}
      />
      <button type="submit" className="btn-primary">
        Request access
      </button>
    </form>
  );
}

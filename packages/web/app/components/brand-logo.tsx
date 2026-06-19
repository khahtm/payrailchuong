/**
 * PayRail brand logo — mark + wordmark. The mark is the product itself: one source
 * node fanning out to many destinations (one funding action, many payouts).
 */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect x="0.5" y="0.5" width="31" height="31" rx="9" fill="#0d1813" stroke="#1f3329" />
      {/* fan-out edges: source -> three destinations */}
      <path d="M11 16 L21 8" stroke="#2bd4a0" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
      <path d="M11 16 L21 16" stroke="#2bd4a0" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
      <path d="M11 16 L21 24" stroke="#2bd4a0" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
      {/* source node */}
      <circle cx="10" cy="16" r="3.4" fill="#2bd4a0" />
      {/* destination nodes */}
      <circle cx="22" cy="8" r="2.1" fill="#eaf2ed" />
      <circle cx="22" cy="16" r="2.1" fill="#eaf2ed" />
      <circle cx="22" cy="24" r="2.1" fill="#eaf2ed" />
    </svg>
  );
}

export function BrandLogo({ size = 28 }: { size?: number }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <BrandMark size={size} />
      <span
        style={{
          fontFamily: "var(--font-display)",
          fontWeight: 600,
          fontSize: size * 0.74,
          letterSpacing: "-0.01em",
          color: "var(--fg)",
        }}
      >
        PayRail
      </span>
    </span>
  );
}

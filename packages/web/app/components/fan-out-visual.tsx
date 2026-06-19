/** Fan-out visual: payer funds once -> Arc hub -> native USDC across chains (PRD §9.3). */
export function FanOutVisual() {
  const dests = [
    { y: 52, name: "Arc", note: "same-chain" },
    { y: 110, name: "Base", note: "via CCTP" },
    { y: 168, name: "Arbitrum", note: "via CCTP" },
  ];
  return (
    <svg viewBox="0 0 760 220" style={{ width: "100%", height: "auto" }} role="img" aria-label="Payer funds once on Arc; USDC fans out to recipients across multiple chains">
      <defs>
        <linearGradient id="edge" x1="0" x2="1">
          <stop offset="0" stopColor="#2bd4a0" stopOpacity="0.15" />
          <stop offset="1" stopColor="#2bd4a0" stopOpacity="0.9" />
        </linearGradient>
        <radialGradient id="hub" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#103a2c" />
          <stop offset="1" stopColor="#0a1f18" />
        </radialGradient>
      </defs>

      {/* payer -> hub */}
      <line x1="92" y1="110" x2="300" y2="110" stroke="url(#edge)" strokeWidth="2" />
      <line x1="92" y1="110" x2="300" y2="110" stroke="#2bd4a0" strokeWidth="2" className="flow-edge" opacity="0.9" />

      {/* hub -> destinations */}
      {dests.map((d, i) => (
        <g key={i}>
          <path d={`M392 110 C 470 110, 480 ${d.y}, 560 ${d.y}`} stroke="url(#edge)" strokeWidth="2" fill="none" />
          <path d={`M392 110 C 470 110, 480 ${d.y}, 560 ${d.y}`} stroke="#2bd4a0" strokeWidth="2" fill="none" className="flow-edge" opacity="0.8" />
        </g>
      ))}

      {/* payer */}
      <rect x="16" y="86" width="92" height="48" rx="11" fill="#0d1813" stroke="#1f3329" />
      <text x="62" y="108" fill="#eaf2ed" fontSize="13" fontWeight="600" textAnchor="middle" fontFamily="var(--font-body)">Payer</text>
      <text x="62" y="124" fill="#7e988c" fontSize="10" textAnchor="middle" fontFamily="var(--font-body)">funds once</text>

      {/* Arc hub */}
      <circle cx="346" cy="110" r="46" fill="url(#hub)" stroke="#2bd4a0" strokeWidth="1.5" />
      <text x="346" y="106" fill="#2bd4a0" fontSize="16" fontWeight="600" textAnchor="middle" fontFamily="var(--font-display)">Arc</text>
      <text x="346" y="123" fill="#b9ccc3" fontSize="9.5" textAnchor="middle" fontFamily="var(--font-body)">USDC hub</text>

      {/* destinations */}
      {dests.map((d, i) => (
        <g key={i}>
          <rect x="560" y={d.y - 19} width="184" height="38" rx="10" fill="#0d1813" stroke="#1f3329" />
          <circle cx="582" cy={d.y} r="4" fill="#2bd4a0" />
          <text x="598" y={d.y - 1} fill="#eaf2ed" fontSize="12.5" fontWeight="600" fontFamily="var(--font-body)">{d.name}</text>
          <text x="598" y={d.y + 12} fill="#7e988c" fontSize="9.5" fontFamily="var(--font-body)">{d.note} · native USDC</text>
        </g>
      ))}

      <text x="196" y="100" fill="#7e988c" fontSize="10" textAnchor="middle" fontFamily="var(--font-body)">USDC</text>
      <text x="470" y="44" fill="#7e988c" fontSize="10" fontFamily="var(--font-body)">gasless claim</text>
    </svg>
  );
}

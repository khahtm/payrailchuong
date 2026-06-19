"use client";

import { useEffect, useState } from "react";
import { BrandMark } from "./brand-logo";

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="site-header" data-scrolled={scrolled}>
      <div className="container nav">
        <a href="/" aria-label="PayRail home" style={{ display: "inline-flex" }}>
          <BrandMark size={44} />
        </a>
        <nav className="nav-links">
          <a href="/#how">How it works</a>
          <a href="/#trust">Trust</a>
          <a href="/#use-cases">Use cases</a>
          <a href="/dashboard">Dashboard</a>
        </nav>
        <a href="/#access" className="btn-primary" style={{ padding: "0.6rem 1.1rem", fontSize: "0.9rem" }}>
          Request access
        </a>
      </div>
    </header>
  );
}

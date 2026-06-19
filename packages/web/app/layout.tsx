import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Fraunces, Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";

// Editorial serif display + Vietnamese-ready body (SEA-focused product).
const display = Fraunces({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});
const body = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PayRail — Pay anyone, anywhere",
  description:
    "Batch payouts on Arc: fund once in USDC, recipients claim gasless across chains. No wallet, no gas, no token juggling.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, type SearchItem } from "./search";

export const REPO = "https://github.com/vibhorrrrr/fintel-ai";

export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#f0b440" />
      <path d="M8 22 L13 15 L17 18 L24 9" fill="none" stroke="#1a1405" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="9" r="2.2" fill="#1a1405" />
    </svg>
  );
}

const LINKS = [
  { href: "/screener", label: "Screener", keep: true },
  { href: "/backtest", label: "Backtest" },
  { href: "/methodology", label: "Methodology" },
];

export function Nav({ items, nifty }: { items: SearchItem[]; nifty: { level: number; changePct: number } }) {
  const path = usePathname();
  return (
    <header className="nav">
      <a href="#main" className="skip">Skip to content</a>
      <div className="wrap">
        <Link href="/" className="brand" aria-label="Fintel home">
          <Mark />
          Fintel
        </Link>
        <nav className="nav-links" aria-label="Primary">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} data-keep={l.keep || undefined} aria-current={path.startsWith(l.href) ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="nav-right">
          <span className="ticker-pill num">
            NIFTY 50 <strong>{nifty.level.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</strong>
            <span className={nifty.changePct >= 0 ? "up" : "down"}>
              {nifty.changePct >= 0 ? "+" : ""}{(nifty.changePct * 100).toFixed(2)}%
            </span>
          </span>
          {path !== "/" && (
            <div style={{ width: 240 }} className="nav-search">
              <Search items={items} compact />
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export function Footer({ generatedAt }: { generatedAt: string }) {
  return (
    <footer className="footer">
      <div className="wrap">
        <div style={{ display: "grid", gap: 10 }}>
          <span className="brand"><Mark size={20} /> Fintel</span>
          <p className="disclaimer">
            Educational research built from public market data, not investment advice. Fintel is not registered with
            SEBI as an investment adviser or research analyst. Scores are relative rankings within the NIFTY 50 and
            model outputs can be wrong. Do your own research before investing.
          </p>
        </div>
        <div style={{ display: "grid", gap: 6, alignContent: "start" }}>
          <Link href="/methodology">Methodology</Link>
          <a href={REPO} target="_blank" rel="noreferrer">Source on GitHub</a>
          <span className="faint">Data refreshed {new Date(generatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} IST</span>
        </div>
      </div>
    </footer>
  );
}

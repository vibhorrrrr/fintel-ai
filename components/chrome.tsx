"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Search, type SearchItem } from "./search";
import { ThemeToggle } from "./theme-toggle";

export const REPO = "https://github.com/vibhorrrrr/fintel-ai";

export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#0D1A1F" stroke="var(--rule)" strokeWidth="1" />
      <path d="M5.5 16.5 C9.5 16.5 11.5 10.5 16 10.5 C20.5 10.5 22.5 16.5 26.5 16.5" fill="none" stroke="#7C98A2" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M5.5 22.5 C10.5 22.5 12.5 13.5 16 13.5 C19.5 13.5 21.5 22.5 26.5 22.5" fill="none" stroke="#EDEFE9" strokeWidth="2.1" strokeLinecap="round" />
      <line x1="16" y1="10.5" x2="16" y2="23.5" stroke="var(--signal)" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="16" cy="10.5" r="2.2" fill="var(--signal)" />
    </svg>
  );
}

const LINKS = [
  { href: "/screener", label: "Screener" },
  { href: "/backtest", label: "Backtest" },
  { href: "/methodology", label: "Methodology" },
];

export function Nav({ items, nifty }: { items: SearchItem[]; nifty: { level: number; changePct: number } }) {
  const path = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [path]);

  useEffect(() => {
    const main = document.getElementById("main");
    const footer = document.querySelector("footer");
    if (menuOpen) {
      document.body.style.overflow = "hidden";
      main?.setAttribute("inert", "");
      footer?.setAttribute("inert", "");
      closeBtnRef.current?.focus();
    } else {
      document.body.style.overflow = "";
      main?.removeAttribute("inert");
      footer?.removeAttribute("inert");
    }
    return () => {
      document.body.style.overflow = "";
      main?.removeAttribute("inert");
      footer?.removeAttribute("inert");
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const closeMenu = () => {
    setMenuOpen(false);
    setTimeout(() => menuBtnRef.current?.focus(), 0);
  };

  return (
    <>
      <header className="nav" data-scrolled={scrolled ? "true" : undefined}>
        <a href="#main" className="skip">Skip to content</a>
        <div className="wrap nav-inner">
          <Link href="/" className="brand" aria-label="Fintel home">
            <Mark />
            <span>Fintel</span>
          </Link>
          <nav className="nav-links" aria-label="Primary">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} aria-current={path.startsWith(l.href) ? "page" : undefined}>
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="nav-right">
            <span className="ticker-pill num">
              <span className="ticker-label">NIFTY 50</span>
              <strong>{nifty.level.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</strong>
              <span className={nifty.changePct >= 0 ? "up" : "down"}>
                {nifty.changePct >= 0 ? "+" : "−"}{(Math.abs(nifty.changePct) * 100).toFixed(2)}%
              </span>
            </span>
            {path !== "/" && (
              <div style={{ width: 240 }} className="nav-search">
                <Search items={items} compact />
              </div>
            )}
            <ThemeToggle />
            <button
              ref={menuBtnRef}
              type="button"
              className="nav-menu-btn"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-sheet"
              aria-label="Open navigation menu"
              onClick={() => setMenuOpen(true)}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div
          id="mobile-nav-sheet"
          className="mobile-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="Site navigation"
        >
          <div className="mobile-sheet-head">
            <Link href="/" className="brand" onClick={() => setMenuOpen(false)}>
              <Mark />
              <span>Fintel</span>
            </Link>
            <button
              ref={closeBtnRef}
              type="button"
              className="theme-btn"
              aria-label="Close navigation menu"
              onClick={closeMenu}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <nav className="mobile-sheet-links" aria-label="Mobile navigation">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={path.startsWith(l.href) ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="mobile-sheet-foot">
            <span>Appearance</span>
            <ThemeToggle />
          </div>
        </div>
      )}
    </>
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

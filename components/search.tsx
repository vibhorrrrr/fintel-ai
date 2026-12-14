"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export type SearchItem = { symbol: string; company: string; sector: string; aliases?: string[] };

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9&]/g, "");

function score(item: SearchItem, q: string): number {
  if (!q) return 1;
  const terms = [item.symbol, item.company, ...(item.aliases ?? [])].map(norm);
  let best = 0;
  for (const t of terms) {
    if (t === q) best = Math.max(best, 100);
    else if (t.startsWith(q)) best = Math.max(best, 80 - t.length / 10);
    else if (t.includes(q)) best = Math.max(best, 50 - t.length / 10);
  }
  // Also match word starts: "sun ph" -> Sun Pharmaceutical
  const words = item.company.toUpperCase().split(/\s+/).map(norm);
  if (q.length >= 2 && words.some((w) => w.startsWith(q))) best = Math.max(best, 60);
  return best;
}

export function Search({ items, compact = false, autoFocus = false }: { items: SearchItem[]; compact?: boolean; autoFocus?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  const results = useMemo(() => {
    const nq = norm(q);
    return items
      .map((it) => ({ it, s: score(it, nq) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || a.it.company.localeCompare(b.it.company))
      .slice(0, 8)
      .map((x) => x.it);
  }, [q, items]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !["INPUT", "TEXTAREA"].includes(t.tagName)) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (s: SearchItem) => {
    setOpen(false);
    setQ("");
    router.push(`/stock/${encodeURIComponent(s.symbol)}`);
  };

  return (
    <div className={`search${compact ? "" : " lg"}`}>
      <div className="search-box">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden style={{ color: "var(--muted)" }}>
          <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
        </svg>
        <input
          ref={input}
          autoFocus={autoFocus}
          value={q}
          role="combobox"
          aria-expanded={open}
          aria-controls={id}
          aria-autocomplete="list"
          aria-label="Search NIFTY 50 companies"
          placeholder={compact ? "Search stocks" : "Search a NIFTY 50 company, e.g. Infosys, HUL, L&T"}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === "Enter" && results[active]) go(results[active]);
            if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
          }}
        />
        <span className="kbd">/</span>
      </div>
      {open && (q || !compact) && (
        <div className="search-menu" role="listbox" id={id}>
          {results.length === 0 ? (
            <div className="search-empty">No NIFTY 50 company matches “{q}”.</div>
          ) : (
            results.map((r, i) => (
              <div
                key={r.symbol}
                role="option"
                aria-selected={i === active}
                className="search-item"
                onMouseDown={(e) => { e.preventDefault(); go(r); }}
                onMouseEnter={() => setActive(i)}
              >
                <span className="sym">{r.symbol}</span>
                <span>{r.company}</span>
                <span className="sec">{r.sector}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

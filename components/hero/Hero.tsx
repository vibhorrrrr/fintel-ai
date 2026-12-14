"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Search, type SearchItem } from "@/components/search";
import { Sparkline } from "@/components/charts";
import { pct, tone } from "@/lib/format";
import { Ridgeline, type StockMorphTarget } from "./Ridgeline";

export interface RankedStockRow {
  symbol: string;
  company: string;
  sector: string;
  rank: number;
  composite: number;
  changePct: number | null;
  spark: number[];
}

interface HeroProps {
  asOfLabel: string;
  asOfRaw: string;
  items: SearchItem[];
  top: RankedStockRow[];
}

const QUICK_SYMBOLS = ["RELIANCE", "TCS", "HDFCBANK", "INFY", "ITC"];

export function Hero({ asOfLabel, asOfRaw, items, top }: HeroProps) {
  const [activeStock, setActiveStock] = useState<StockMorphTarget | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const bySymbol = new Map(top.map((r) => [r.symbol, r]));

  const activateStock = (sym: string, company?: string) => {
    const row = bySymbol.get(sym);
    setActiveStock({
      symbol: sym,
      company: row?.company ?? company ?? sym,
      spark: row?.spark ?? [],
      isDaily: false,
    });
  };

  // Mobile snap carousel observer: activates morph for snapped card
  useEffect(() => {
    const grid = boardRef.current;
    if (!grid || window.innerWidth >= 1024) return;
    const cols = Array.from(grid.querySelectorAll<HTMLElement>("[data-symbol]"));
    if (!cols.length) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.75) {
            const sym = entry.target.getAttribute("data-symbol");
            if (sym) activateStock(sym);
          }
        }
      },
      { root: grid, threshold: 0.75 },
    );
    cols.forEach((c) => io.observe(c));
    return () => io.disconnect();
  }, []);

  return (
    <section className="hero" aria-label="Overview and stock search">
      <div className="hero-inner">
        <div className="hero-main">
          <div className="hero-copy">
            <h1 className="hero-h1">
              <span className="hero-h1-line"><span>Research every NIFTY</span></span>
              <span className="hero-h1-line"><span>50 stock the way a</span></span>
              <span className="hero-h1-line"><span>quant desk would.</span></span>
            </h1>
            <p className="hero-lede">
              Fintel ranks the index on five factors, values each company with three independent models, and simulates
              a year of prices to show the range of outcomes. Every number links back to its inputs.
            </p>
            <div className="hero-search-wrap">
              <Search items={items} />
            </div>
            <div className="hero-quick">
              <span>Try</span>
              {QUICK_SYMBOLS.map((sym) => {
                const item = items.find((i) => i.symbol === sym);
                return (
                  <Link
                    key={sym}
                    href={`/stock/${sym}`}
                    onMouseEnter={() => activateStock(sym, item?.company)}
                    onFocus={() => activateStock(sym, item?.company)}
                    onMouseLeave={() => setActiveStock(null)}
                    onBlur={() => setActiveStock(null)}
                  >
                    {sym}
                  </Link>
                );
              })}
            </div>
          </div>

          <Ridgeline asOfLabel={asOfLabel} asOfRaw={asOfRaw} activeStock={activeStock} />
        </div>

        <div className="board-wrap" onMouseLeave={() => setActiveStock(null)}>
          <div className="board-head">
            <h2 className="board-title">Top ranked today</h2>
            <Link href="/screener" className="board-link">
              Open the screener
            </Link>
          </div>

          <div ref={boardRef} className="board-grid" role="list" aria-label="Top ranked NIFTY 50 stocks">
            {top.map((r) => (
              <Link
                key={r.symbol}
                href={`/stock/${encodeURIComponent(r.symbol)}`}
                className="board-col"
                role="listitem"
                data-symbol={r.symbol}
                onMouseEnter={() => activateStock(r.symbol)}
                onFocus={() => activateStock(r.symbol)}
                onBlur={() => setActiveStock(null)}
              >
                <div className="board-col-top">
                  <span className="board-rank num">#{r.rank}</span>
                  <span className="board-name">{r.company}</span>
                  <span className="board-sector">{r.sector}</span>
                </div>
                <div className="board-col-bottom">
                  <span className="board-score num">{r.composite}</span>
                  <span className="board-right">
                    <Sparkline values={r.spark} width={84} height={24} className="board-spark" />
                    <span className={`board-chg num ${tone(r.changePct)}`}>
                      {pct(r.changePct, 2, true).replace("-", "\u2212")}
                    </span>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

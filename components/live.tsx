"use client";

import { useEffect, useState } from "react";

type Quote = { price: number; previousClose: number; time: number };

/** Polls /api/quote once a minute and falls back to the snapshot price. */
export function LivePrice({ symbol, price, previousClose, fair }: { symbol: string; price: number; previousClose: number | null; fair: number | null }) {
  const [q, setQ] = useState<Quote | null>(null);

  useEffect(() => {
    let stop = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/quote?symbol=${encodeURIComponent(symbol)}`);
        if (res.ok && !stop) setQ(await res.json());
      } catch { /* keep snapshot */ }
    };
    load();
    const t = setInterval(load, 60_000);
    return () => { stop = true; clearInterval(t); };
  }, [symbol]);

  const p = q?.price ?? price;
  const prev = q?.previousClose ?? previousClose;
  const ch = prev ? p / prev - 1 : null;
  const up = fair ? fair / p - 1 : null;
  return (
    <div style={{ textAlign: "right" }}>
      <div className="price-big">₹{p.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
      <div style={{ marginTop: 8, display: "flex", gap: 12, justifyContent: "flex-end", alignItems: "center", fontSize: 14 }}>
        {ch != null && <span className={`num ${ch >= 0 ? "up" : "down"}`}>{ch >= 0 ? "+" : ""}{(ch * 100).toFixed(2)}% today</span>}
        {up != null && <span className="num muted">{up >= 0 ? "+" : ""}{(up * 100).toFixed(1)}% to fair value</span>}
        <span className="muted" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
          {q ? <><i className="live-dot" /> live · 15 min delayed</> : "last close"}
        </span>
      </div>
    </div>
  );
}

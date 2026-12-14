"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ScreenRow } from "@/lib/research";
import { Sparkline } from "./charts";
import { useWatchlist } from "./watch";
import { crore, heat, pct, price, tone } from "@/lib/format";

type Key = "rank" | "company" | "price" | "changePct" | "marketCap" | "upside" | "pe" | "y1" | "vol" | "value" | "quality" | "growth" | "momentum" | "lowRisk";

const COLS: { key: Key; label: string; num?: boolean }[] = [
  { key: "rank", label: "#" },
  { key: "company", label: "Company" },
  { key: "price", label: "Price", num: true },
  { key: "changePct", label: "Day", num: true },
  { key: "marketCap", label: "Mkt cap", num: true },
  { key: "upside", label: "To fair value", num: true },
  { key: "pe", label: "P/E", num: true },
  { key: "y1", label: "1Y", num: true },
  { key: "value", label: "Val", num: true },
  { key: "quality", label: "Qual", num: true },
  { key: "growth", label: "Grow", num: true },
  { key: "momentum", label: "Mom", num: true },
  { key: "lowRisk", label: "Risk", num: true },
];

const get = (r: ScreenRow, k: Key): number | string | null =>
  k in r.scores ? r.scores[k as keyof ScreenRow["scores"]] : (r[k as keyof ScreenRow] as number | string | null);

export function Screener({ rows }: { rows: ScreenRow[] }) {
  const sectors = useMemo(() => [...new Set(rows.map((r) => r.sector))].sort(), [rows]);
  const [sector, setSector] = useState("All");
  const [stance, setStance] = useState("All");
  const [q, setQ] = useState("");
  const [onlyWatch, setOnlyWatch] = useState(false);
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: "rank", dir: 1 });
  const { list, toggle } = useWatchlist();

  const shown = useMemo(() => {
    const nq = q.trim().toLowerCase();
    return rows
      .filter((r) => sector === "All" || r.sector === sector)
      .filter((r) => stance === "All" || r.stance === stance)
      .filter((r) => !onlyWatch || list.includes(r.symbol))
      .filter((r) => !nq || r.symbol.toLowerCase().includes(nq) || r.company.toLowerCase().includes(nq))
      .sort((a, b) => {
        const x = get(a, sort.key), y = get(b, sort.key);
        if (x == null) return 1;
        if (y == null) return -1;
        return (typeof x === "string" ? x.localeCompare(y as string) : (x as number) - (y as number)) * sort.dir;
      });
  }, [rows, sector, stance, q, onlyWatch, list, sort]);

  const click = (key: Key) =>
    setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: key === "rank" || key === "company" || key === "pe" ? 1 : -1 }));

  return (
    <>
      <div className="toolbar">
        <input className="field" placeholder="Filter by name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter by name" />
        <select value={sector} onChange={(e) => setSector(e.target.value)} aria-label="Sector">
          <option>All</option>
          {sectors.map((s) => <option key={s}>{s}</option>)}
        </select>
        <div className="seg" role="group" aria-label="Stance">
          {["All", "Favorable", "Neutral", "Cautious"].map((s) => <button key={s} aria-pressed={stance === s} onClick={() => setStance(s)}>{s}</button>)}
        </div>
        <button className="btn sm" aria-pressed={onlyWatch} onClick={() => setOnlyWatch((w) => !w)} style={onlyWatch ? { borderColor: "var(--accent)", color: "var(--accent)" } : undefined}>
          ★ Watchlist {list.length ? `(${list.length})` : ""}
        </button>
        <span className="muted" style={{ marginLeft: "auto", fontSize: 13 }}>{shown.length} of {rows.length}</span>
      </div>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th aria-label="Watch" />
              {COLS.map((c) => (
                <th key={c.key} className={c.num ? "r" : undefined} onClick={() => click(c.key)} aria-sort={sort.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
                  {c.label}{sort.key === c.key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
                </th>
              ))}
              <th>6M</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.symbol}>
                <td><button className="star" aria-pressed={list.includes(r.symbol)} aria-label={`Watch ${r.symbol}`} onClick={() => toggle(r.symbol)}>{list.includes(r.symbol) ? "★" : "☆"}</button></td>
                <td className="num faint">{r.rank}</td>
                <td>
                  <Link href={`/stock/${encodeURIComponent(r.symbol)}`} style={{ display: "grid" }}>
                    <span style={{ fontWeight: 500 }}>{r.company} <span className={`stance ${r.stance}`} style={{ fontSize: 10.5, marginLeft: 4 }}>{r.composite}</span></span>
                    <span className="mono faint" style={{ fontSize: 11.5 }}>{r.symbol} · {r.sector}</span>
                  </Link>
                </td>
                <td className="r num">{price(r.price)}</td>
                <td className={`r num ${tone(r.changePct)}`}>{pct(r.changePct, 2, true)}</td>
                <td className="r num muted">{crore(r.marketCap)}</td>
                <td className={`r num ${tone(r.upside)}`}>{pct(r.upside, 0, true)}</td>
                <td className="r num">{r.pe?.toFixed(1) ?? "—"}</td>
                <td className={`r num ${tone(r.y1)}`}>{pct(r.y1, 0, true)}</td>
                {(["value", "quality", "growth", "momentum", "lowRisk"] as const).map((k) => (
                  <td key={k} className="r"><span className="pctile" style={heat(r.scores[k])}>{r.scores[k]}</span></td>
                ))}
                <td><Sparkline values={r.spark} width={80} height={24} /></td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr><td colSpan={COLS.length + 2} style={{ padding: 40, textAlign: "center" }} className="muted">
                {onlyWatch ? "Your watchlist is empty. Star a stock to add it." : "No stocks match these filters."}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

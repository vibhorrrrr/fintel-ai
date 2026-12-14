"use client";

import { useMemo, useRef, useState } from "react";
import { dateLabel } from "@/lib/format";

const W = 760;

export type Fmt = "rupee" | "multiple" | "index";
const FORMATS: Record<Fmt, (v: number) => string> = {
  rupee: (v) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`,
  multiple: (v) => `${v.toFixed(2)}x`,
  index: (v) => v.toFixed(0),
};

type Series = { name: string; color: string; values: number[]; dash?: string; width?: number };

function scale(min: number, max: number, a: number, b: number) {
  const span = max - min || 1;
  return (v: number) => a + ((v - min) / span) * (b - a);
}

function ticks(min: number, max: number, n = 4) {
  const step = (max - min) / n;
  return Array.from({ length: n + 1 }, (_, i) => min + step * i);
}

/** Shared hover logic: maps pointer x to the nearest index. */
function useHover(count: number, pad: number, padR = pad) {
  const ref = useRef<SVGSVGElement>(null);
  const [i, setI] = useState<number | null>(null);
  const onMove = (e: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const x = ((e.clientX - r.left) / r.width) * W;
    const idx = Math.round(((x - pad) / (W - pad - padR)) * (count - 1));
    setI(Math.max(0, Math.min(count - 1, idx)));
  };
  return { ref, i, onMove, onLeave: () => setI(null) };
}

export function LineChart({
  dates, series, height = 280, fmt = "index", rebase = false, area = true,
}: { dates: string[]; series: Series[]; height?: number; fmt?: Fmt; rebase?: boolean; area?: boolean }) {
  const format = FORMATS[fmt];
  const H = height, padX = 8, padR = 58, padTop = 14, padBottom = 26;
  const data = useMemo(
    () => series.map((s) => ({ ...s, values: rebase ? s.values.map((v) => (v / s.values[0]) * 100) : s.values })),
    [series, rebase],
  );
  const all = data.flatMap((s) => s.values);
  const lo = Math.min(...all), hi = Math.max(...all);
  const pad = (hi - lo) * 0.08;
  const y = scale(lo - pad, hi + pad, H - padBottom, padTop);
  const x = scale(0, dates.length - 1, padX, W - padR);
  const hover = useHover(dates.length, padX, padR);
  const path = (vals: number[]) => vals.map((v, k) => `${k ? "L" : "M"}${x(k).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const labelIdx = [0, Math.floor(dates.length / 3), Math.floor((2 * dates.length) / 3), dates.length - 1];

  return (
    <div className="chart">
      <svg ref={hover.ref} viewBox={`0 0 ${W} ${H}`} onPointerMove={hover.onMove} onPointerLeave={hover.onLeave} role="img" aria-label={series.map((s) => s.name).join(" vs ")}>
        <defs>
          <linearGradient id="fill0" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={data[0].color} stopOpacity=".22" />
            <stop offset="1" stopColor={data[0].color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks(lo - pad, hi + pad).map((t) => (
          <g key={t}>
            <line className="grid-line" x1={padX} x2={W - padR} y1={y(t)} y2={y(t)} strokeDasharray="2 4" />
            <text className="axis" x={W - 2} y={y(t) + 3.5} textAnchor="end">{format(t)}</text>
          </g>
        ))}
        {labelIdx.map((k, n) => (
          <text key={k} className="axis" x={x(k)} y={H - 6} textAnchor={n === 0 ? "start" : n === 3 ? "end" : "middle"}>
            {dateLabel(dates[k]).replace(/^\d+ /, "")}
          </text>
        ))}
        {area && <path d={`${path(data[0].values)}L${x(dates.length - 1)},${H - padBottom}L${x(0)},${H - padBottom}Z`} fill="url(#fill0)" />}
        {[...data].reverse().map((s) => (
          <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={s.width ?? 1.8} strokeDasharray={s.dash} strokeLinejoin="round" />
        ))}
        {hover.i != null && (
          <g>
            <line x1={x(hover.i)} x2={x(hover.i)} y1={padTop} y2={H - padBottom} stroke="var(--line-2)" />
            {data.map((s) => <circle key={s.name} cx={x(hover.i!)} cy={y(s.values[hover.i!])} r="3.5" fill={s.color} stroke="var(--bg)" strokeWidth="2" />)}
          </g>
        )}
      </svg>
      {hover.i != null && (
        <div className="tooltip" style={{ left: `${(x(hover.i) / W) * 100}%`, top: `${(y(Math.max(...data.map((s) => s.values[hover.i!]))) / H) * 100}%` }}>
          <div className="muted" style={{ marginBottom: 4 }}>{dateLabel(dates[hover.i])}</div>
          {data.map((s) => (
            <div key={s.name} className="num"><span style={{ color: s.color }}>●</span> {s.name} {format(s.values[hover.i!])}</div>
          ))}
        </div>
      )}
    </div>
  );
}

const RANGES = [
  { key: "6M", days: 126 },
  { key: "1Y", days: 252 },
  { key: "3Y", days: 756 },
  { key: "5Y", days: 1300 },
] as const;

/** Stock vs NIFTY, rebased to 100, with range toggle. Data is weekly then daily for the last week. */
export function PriceChart({ dates, stock, index, symbol }: { dates: string[]; stock: number[]; index: number[]; symbol: string }) {
  const [range, setRange] = useState<(typeof RANGES)[number]["key"]>("1Y");
  const [mode, setMode] = useState<"price" | "relative">("price");
  const days = RANGES.find((r) => r.key === range)!.days;
  const cut = Math.max(0, dates.length - Math.ceil(days / 5) - 1);
  const d = dates.slice(cut), s = stock.slice(cut), i = index.slice(cut);
  const change = s[s.length - 1] / s[0] - 1, ichange = i[i.length - 1] / i[0] - 1;
  return (
    <div>
      <div className="sec-head" style={{ alignItems: "center" }}>
        <div className="legend">
          <span><i style={{ background: "var(--accent)" }} />{symbol} <b className={`num ${change >= 0 ? "up" : "down"}`}>{change >= 0 ? "+" : ""}{(change * 100).toFixed(1)}%</b></span>
          {mode === "relative" && <span><i style={{ background: "var(--blue)" }} />NIFTY 50 <b className={`num ${ichange >= 0 ? "up" : "down"}`}>{ichange >= 0 ? "+" : ""}{(ichange * 100).toFixed(1)}%</b></span>}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <div className="seg" role="group" aria-label="Chart mode">
            <button aria-pressed={mode === "price"} onClick={() => setMode("price")}>Price</button>
            <button aria-pressed={mode === "relative"} onClick={() => setMode("relative")}>vs NIFTY</button>
          </div>
          <div className="seg" role="group" aria-label="Range">
            {RANGES.map((r) => <button key={r.key} aria-pressed={range === r.key} onClick={() => setRange(r.key)}>{r.key}</button>)}
          </div>
        </div>
      </div>
      {mode === "price" ? (
        <LineChart dates={d} series={[{ name: symbol, color: "var(--accent)", values: s }]} fmt="rupee" />
      ) : (
        <LineChart
          dates={d}
          rebase
          series={[
            { name: symbol, color: "var(--accent)", values: s },
            { name: "NIFTY 50", color: "var(--blue)", values: i, width: 1.4 },
          ]}
          fmt="index"
        />
      )}
    </div>
  );
}

export function FanChart({ fan, price, fair }: { fan: { t: number; p5: number; p25: number; p50: number; p75: number; p95: number }[]; price: number; fair: number | null }) {
  const H = 240, padX = 8, padTop = 12, padBottom = 24;
  const lo = Math.min(...fan.map((f) => f.p5)), hi = Math.max(...fan.map((f) => f.p95), fair ?? 0);
  const y = scale(lo * 0.97, hi * 1.03, H - padBottom, padTop);
  const x = scale(0, fan[fan.length - 1].t, padX, W - padX - 70);
  const band = (a: "p5" | "p25", b: "p95" | "p75") =>
    fan.map((f, k) => `${k ? "L" : "M"}${x(f.t)},${y(f[b])}`).join("") + [...fan].reverse().map((f) => `L${x(f.t)},${y(f[a])}`).join("") + "Z";
  const last = fan[fan.length - 1];
  const fmt = (v: number) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="One-year simulated price range">
        {ticks(lo * 0.97, hi * 1.03).map((t) => (
          <g key={t}><line className="grid-line" x1={padX} x2={W - padX - 70} y1={y(t)} y2={y(t)} strokeDasharray="2 4" /></g>
        ))}
        <path d={band("p5", "p95")} fill="var(--accent)" opacity=".10" />
        <path d={band("p25", "p75")} fill="var(--accent)" opacity=".20" />
        <path d={fan.map((f, k) => `${k ? "L" : "M"}${x(f.t)},${y(f.p50)}`).join("")} stroke="var(--accent)" strokeWidth="1.8" fill="none" />
        <line x1={padX} x2={W - padX - 70} y1={y(price)} y2={y(price)} stroke="var(--ink-2)" strokeDasharray="4 4" strokeWidth="1" />
        <text className="axis" x={padX + 4} y={y(price) - 5}>today {fmt(price)}</text>
        {fair && (
          <>
            <line x1={padX} x2={W - padX - 70} y1={y(fair)} y2={y(fair)} stroke="var(--blue)" strokeDasharray="2 3" strokeWidth="1" />
            <text className="axis" x={padX + 4} y={y(fair) - 5} style={{ fill: "var(--blue)" }}>fair value {fmt(fair)}</text>
          </>
        )}
        {(["p95", "p75", "p50", "p25", "p5"] as const).map((k) => (
          <text key={k} className="axis" x={W - padX - 64} y={y(last[k]) + 3}>{k.toUpperCase()} {fmt(last[k])}</text>
        ))}
        {[0, 63, 126, 189, 252].map((t, n) => (
          <text key={t} className="axis" x={x(t)} y={H - 6} textAnchor={n === 0 ? "start" : "middle"}>{n === 0 ? "now" : `${n * 3}m`}</text>
        ))}
      </svg>
    </div>
  );
}

export function Histogram({ bins }: { bins: { x: number; n: number }[] }) {
  const H = 120, max = Math.max(...bins.map((b) => b.n));
  const bw = W / bins.length;
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label="Distribution of one-year returns">
        {bins.map((b, k) => {
          const h = (b.n / max) * H;
          const color = b.x < -0.1 ? "var(--down)" : b.x >= 0.2 ? "var(--up)" : "var(--faint)";
          return <rect key={b.x} x={k * bw + 1} y={H - h} width={bw - 2} height={h} rx="2" fill={color} opacity=".85" />;
        })}
        {bins.map((b, k) => (b.x * 100) % 20 === 0 ? (
          <text key={`t${b.x}`} className="axis" x={k * bw + bw / 2} y={H + 14} textAnchor="middle">{b.x > 0 ? "+" : ""}{Math.round(b.x * 100)}%</text>
        ) : null)}
      </svg>
    </div>
  );
}

export function Sparkline({
  values,
  width = 96,
  height = 28,
  className,
}: {
  values: number[];
  width?: number;
  height?: number;
  className?: string;
}) {
  if (values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values);
  const y = scale(lo, hi, height - 2, 2), x = scale(0, values.length - 1, 1, width - 1);
  const up = values[values.length - 1] >= values[0];
  return (
    <svg className={className} width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path d={values.map((v, k) => `${k ? "L" : "M"}${x(k).toFixed(1)},${y(v).toFixed(1)}`).join("")} fill="none" stroke={up ? "var(--gain)" : "var(--loss)"} strokeWidth="1.5" />
    </svg>
  );
}

export function ScoreRing({ score, size = 132 }: { score: number; size?: number }) {
  const r = size / 2 - 8, c = 2 * Math.PI * r;
  const color = score >= 65 ? "var(--up)" : score <= 35 ? "var(--down)" : "var(--accent)";
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--line)" strokeWidth="8" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth="8" fill="none" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} />
      </svg>
      <div className="center"><div><strong>{score}</strong><span>score / 100</span></div></div>
    </div>
  );
}

// Cross-sectional factor model.
//
// Every metric is converted to a percentile rank across the universe (and,
// for valuation, blended with the rank inside the sector so banks are not
// compared to software on P/E). A factor score is the mean of its metric
// percentiles; the composite is a weighted mean of factor scores. Missing
// data scores a neutral 50 so a gap never reads as a signal.

import type { Factor, FactorProfile, Metric, StockEntry } from "../types";
import { FACTORS } from "../types";
import { alignedReturns, annualVol, beta, dailyReturns, drawdown, mean, percentileRanks, trailingReturn } from "./stats";

export const WEIGHTS: Record<Factor, number> = { value: 0.2, quality: 0.25, growth: 0.15, momentum: 0.25, lowRisk: 0.15 };

export const FACTOR_LABELS: Record<Factor, string> = {
  value: "Value",
  quality: "Quality",
  growth: "Growth",
  momentum: "Momentum",
  lowRisk: "Low risk",
};

type MetricDef = {
  key: string;
  label: string;
  factor: Factor;
  format: Metric["format"];
  /** Higher is better after this transform. */
  higherIsBetter: boolean;
  sectorRelative?: boolean;
  get: (s: StockEntry, ctx: Ctx) => number | null;
};

type Ctx = { indexReturns: (number | null)[] };

const pos = (x: number | null | undefined) => (x != null && Number.isFinite(x) ? x : null);
const inv = (x: number | null | undefined) => (x != null && x > 0 ? 1 / x : null);

export function cagr(series: [string, number][] | undefined, years = 3): number | null {
  if (!series || series.length < 2) return null;
  const s = series.slice(-(years + 1));
  const a = s[0][1], b = s[s.length - 1][1];
  const n = s.length - 1;
  if (a <= 0 || b <= 0) return null;
  return (b / a) ** (1 / n) - 1;
}

const ONE_YEAR = 252;

export const METRICS: MetricDef[] = [
  { key: "earningsYield", label: "Earnings yield", factor: "value", format: "pct", higherIsBetter: true, sectorRelative: true,
    get: (s) => inv(s.fundamentals?.forwardPE ?? s.fundamentals?.trailingPE) },
  { key: "bookYield", label: "Book-to-price", factor: "value", format: "x", higherIsBetter: true, sectorRelative: true,
    get: (s) => inv(s.fundamentals?.priceToBook) },
  { key: "dividendYield", label: "Dividend yield", factor: "value", format: "pct", higherIsBetter: true,
    get: (s) => pos(s.fundamentals?.dividendYield) },
  { key: "roe", label: "Return on equity", factor: "quality", format: "pct", higherIsBetter: true,
    get: (s) => pos(s.fundamentals?.roe) },
  { key: "operatingMargin", label: "Operating margin", factor: "quality", format: "pct", higherIsBetter: true, sectorRelative: true,
    get: (s) => pos(s.fundamentals?.operatingMargin) },
  { key: "debtToEquity", label: "Debt / equity", factor: "quality", format: "x", higherIsBetter: false,
    get: (s) => (s.fundamentals?.debtToEquity != null ? s.fundamentals.debtToEquity / 100 : null) },
  { key: "earningsGrowth", label: "Earnings growth (YoY)", factor: "growth", format: "pct", higherIsBetter: true,
    get: (s) => pos(s.fundamentals?.earningsGrowth) },
  { key: "revenueGrowth", label: "Revenue growth (YoY)", factor: "growth", format: "pct", higherIsBetter: true,
    get: (s) => pos(s.fundamentals?.revenueGrowth) },
  { key: "incomeCagr", label: "Net income 3y CAGR", factor: "growth", format: "pct", higherIsBetter: true,
    get: (s) => cagr(s.annual?.netIncome) },
  { key: "mom12_1", label: "12-1 month return", factor: "momentum", format: "pct", higherIsBetter: true,
    get: (s) => trailingReturn(s.closes, ONE_YEAR - 21, 21) },
  { key: "mom6", label: "6 month return", factor: "momentum", format: "pct", higherIsBetter: true,
    get: (s) => trailingReturn(s.closes, 126) },
  { key: "trend", label: "Price vs 200-day avg", factor: "momentum", format: "pct", higherIsBetter: true,
    get: (s) => {
      const last = s.closes.slice(-200).filter((c): c is number => c != null);
      return last.length >= 150 ? s.closes[s.closes.length - 1]! / mean(last) - 1 : null;
    } },
  { key: "vol1y", label: "Volatility (1y)", factor: "lowRisk", format: "pct", higherIsBetter: false,
    get: (s) => { const r = dailyReturns(s.closes.slice(-ONE_YEAR - 1)); return r.length > 120 ? annualVol(r) : null; } },
  { key: "beta", label: "Beta to NIFTY", factor: "lowRisk", format: "num", higherIsBetter: false,
    get: (s, ctx) => beta(alignedReturns(s.closes).slice(-ONE_YEAR * 2), ctx.indexReturns.slice(-ONE_YEAR * 2)) },
  { key: "maxDD", label: "Max drawdown (3y)", factor: "lowRisk", format: "pct", higherIsBetter: true,
    get: (s) => { const r = dailyReturns(s.closes.slice(-ONE_YEAR * 3 - 1)); return r.length > 250 ? drawdown(r).max : null; } },
];

export type UniverseRow = { symbol: string; sector: string; entry: StockEntry };

export function factorProfiles(rows: UniverseRow[], indexCloses: (number | null)[]): Map<string, FactorProfile> {
  const ctx: Ctx = { indexReturns: alignedReturns(indexCloses) };
  const raw = METRICS.map((m) => rows.map((r) => m.get(r.entry, ctx)));

  // Percentiles, oriented so 100 is always "better".
  const pct = METRICS.map((m, mi) => {
    const vals = raw[mi].map((v) => (v == null ? null : m.higherIsBetter ? v : -v));
    const global = percentileRanks(vals);
    if (!m.sectorRelative) return global;
    const out = [...global];
    const bySector = new Map<string, number[]>();
    rows.forEach((r, i) => bySector.set(r.sector, [...(bySector.get(r.sector) ?? []), i]));
    for (const members of bySector.values()) {
      if (members.length < 3) continue;
      const local = percentileRanks(members.map((i) => vals[i]));
      members.forEach((i, k) => {
        if (global[i] != null && local[k] != null) out[i] = 0.5 * (global[i] as number) + 0.5 * (local[k] as number);
      });
    }
    return out;
  });

  const composites = rows.map((_, i) => {
    const scores = {} as Record<Factor, number>;
    for (const f of FACTORS) {
      const vals = METRICS.map((m, mi) => (m.factor === f ? pct[mi][i] ?? 50 : null)).filter((v): v is number => v != null);
      scores[f] = Math.round(mean(vals));
    }
    const composite = FACTORS.reduce((a, f) => a + scores[f] * WEIGHTS[f], 0);
    return { scores, composite };
  });

  // Composite is re-ranked to a 0-100 percentile so the headline score means
  // "beats N% of the NIFTY 50", which is easier to read than a weighted mean.
  const compositePct = percentileRanks(composites.map((c) => c.composite));
  const order = rows.map((_, i) => i).sort((a, b) => composites[b].composite - composites[a].composite);
  const rankOf = new Map(order.map((i, k) => [i, k + 1]));

  const out = new Map<string, FactorProfile>();
  rows.forEach((r, i) => {
    const peers = rows.map((p, k) => [p, k] as const).filter(([p]) => p.sector === r.sector);
    const sectorOrder = peers.map(([, k]) => k).sort((a, b) => composites[b].composite - composites[a].composite);
    out.set(r.symbol, {
      symbol: r.symbol,
      scores: composites[i].scores,
      composite: Math.round(compositePct[i] ?? 50),
      rank: rankOf.get(i)!,
      sectorRank: sectorOrder.indexOf(i) + 1,
      sectorSize: peers.length,
      metrics: METRICS.map((m, mi) => ({
        key: m.key, label: m.label, factor: m.factor, format: m.format,
        value: raw[mi][i], pct: pct[mi][i] == null ? null : Math.round(pct[mi][i] as number),
      })),
    });
  });
  return out;
}

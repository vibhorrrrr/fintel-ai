// Assembles research reports from the snapshot. Everything here is a pure
// function of the data, computed once per process and memoised.

import { snapshot } from "./data";
import type { FactorProfile, Report, Risk, StockEntry } from "./types";
import { FACTORS } from "./types";
import { universe, findStock, type Stock } from "./universe";
import { FACTOR_LABELS, factorProfiles } from "./quant/factors";
import { valuation } from "./quant/valuation";
import { simulate } from "./quant/montecarlo";
import { backtest, type BacktestResult } from "./quant/backtest";
import { alignedReturns, annualVol, beta, dailyReturns, drawdown, median, quantile, trailingReturn } from "./quant/stats";
import { costOfEquity } from "./quant/valuation";

type Universe = {
  rows: { stock: Stock; entry: StockEntry }[];
  profiles: Map<string, FactorProfile>;
  sectorPE: Map<string, number>;
  marketPE: number;
  upsides: Map<string, number | null>;
};

let memo: Universe | null = null;
const reports = new Map<string, Report>();
let bt: BacktestResult | null = null;

function load(): Universe {
  if (memo) return memo;
  const snap = snapshot();
  const rows = universe.filter((s) => snap.stocks[s.symbol]).map((stock) => ({ stock, entry: snap.stocks[stock.symbol] }));
  const profiles = factorProfiles(rows.map((r) => ({ symbol: r.stock.symbol, sector: r.stock.sector, entry: r.entry })), snap.index.closes);

  const pe = (e: StockEntry) => e.fundamentals?.forwardPE ?? e.fundamentals?.trailingPE ?? null;
  const valid = (x: number | null): x is number => x != null && x > 0 && x < 150;
  const marketPE = median(rows.map((r) => pe(r.entry)).filter(valid));
  const sectorPE = new Map<string, number>();
  for (const sector of new Set(rows.map((r) => r.stock.sector))) {
    const pes = rows.filter((r) => r.stock.sector === sector).map((r) => pe(r.entry)).filter(valid);
    // Thin sectors borrow strength from the market median.
    sectorPE.set(sector, pes.length >= 3 ? median(pes) : pes.length ? (median(pes) + marketPE) / 2 : marketPE);
  }
  const idx = snap.index.closes;
  const upsides = new Map(rows.map((r) => {
    const b = beta(alignedReturns(r.entry.closes).slice(-504), alignedReturns(idx).slice(-504));
    return [r.stock.symbol, valuation(r.entry, r.entry.price, b, sectorPE.get(r.stock.sector) ?? marketPE).upside] as const;
  }));
  memo = { rows, profiles, sectorPE, marketPE, upsides };
  return memo;
}

function riskOf(entry: StockEntry, indexCloses: (number | null)[]): Risk {
  const r1 = dailyReturns(entry.closes.slice(-253));
  const r3 = dailyReturns(entry.closes.slice(-757));
  const b = beta(alignedReturns(entry.closes).slice(-504), alignedReturns(indexCloses).slice(-504));
  const vol1y = annualVol(r1);
  const dd = drawdown(r3);
  const sorted = [...r1].sort((a, b) => a - b);
  return {
    vol1y,
    beta: b,
    maxDrawdown3y: dd.max,
    currentDrawdown: dd.current,
    var95: quantile(sorted, 0.05),
    level: vol1y < 0.22 ? "Low" : vol1y < 0.32 ? "Moderate" : "High",
  };
}

/** Yahoo's chartPreviousClose is the close before the requested range, so
 *  the day's reference is taken from the series itself. */
function previousClose(closes: (number | null)[]): number | null {
  for (let i = closes.length - 2; i >= 0; i--) if (closes[i] != null) return closes[i];
  return null;
}

const pctText = (x: number) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;

function thesis(r: Omit<Report, "thesis">): Report["thesis"] {
  const ranked = FACTORS.map((f) => ({ f, s: r.factors.scores[f] })).sort((a, b) => b.s - a.s);
  const metric = (key: string) => r.factors.metrics.find((m) => m.key === key);
  const fmt = (key: string) => {
    const m = metric(key);
    if (!m || m.value == null) return null;
    return m.format === "pct" ? `${(m.value * 100).toFixed(1)}%` : m.format === "x" ? `${m.value.toFixed(2)}x` : m.value.toFixed(2);
  };
  const explain: Record<string, (strong: boolean) => string | null> = {
    value: (s) => (fmt("earningsYield") ? `${s ? "Cheap" : "Expensive"} against peers: earnings yield ${fmt("earningsYield")}, book-to-price ${fmt("bookYield") ?? "n/a"}.` : null),
    quality: (s) => (fmt("roe") ? `${s ? "High" : "Low"} quality: return on equity ${fmt("roe")}, operating margin ${fmt("operatingMargin") ?? "n/a"}.` : null),
    growth: (s) => (fmt("earningsGrowth") || fmt("incomeCagr") ? `${s ? "Strong" : "Weak"} growth: earnings ${fmt("earningsGrowth") ?? "n/a"} YoY, net income 3y CAGR ${fmt("incomeCagr") ?? "n/a"}.` : null),
    momentum: (s) => (fmt("mom12_1") ? `${s ? "Strong" : "Weak"} trend: ${fmt("mom12_1")} over 12-1 months, ${fmt("trend")} vs 200-day average.` : null),
    lowRisk: (s) => `${s ? "Defensive" : "Volatile"}: ${(r.risk.vol1y * 100).toFixed(0)}% annual volatility, beta ${r.risk.beta?.toFixed(2) ?? "n/a"}, worst 3y drawdown ${(r.risk.maxDrawdown3y * 100).toFixed(0)}%.`,
  };
  const strengths = ranked.filter((x) => x.s >= 60).slice(0, 3).map((x) => explain[x.f](true)).filter(Boolean) as string[];
  const risks = ranked.filter((x) => x.s <= 40).reverse().slice(0, 3).map((x) => explain[x.f](false)).filter(Boolean) as string[];
  const best = ranked[0], worst = ranked[ranked.length - 1];

  const v = r.valuation;
  const valuationText = v.fairValue
    ? `A weighted blend of ${v.models.filter((m) => m.value).length} models puts fair value at ₹${Math.round(v.fairValue).toLocaleString("en-IN")} (${pctText(v.upside!)}), with a model range of ₹${Math.round(v.low!).toLocaleString("en-IN")}–₹${Math.round(v.high!).toLocaleString("en-IN")}.`
    : "No valuation model applies: earnings are negative or unreported, so Fintel does not publish a fair value.";
  const s = r.simulation;
  const riskText = `Across ${s.paths.toLocaleString("en-IN")} bootstrapped one-year paths, the middle 80% of outcomes lands between ₹${Math.round(s.terminal.p10).toLocaleString("en-IN")} and ₹${Math.round(s.terminal.p90).toLocaleString("en-IN")}; ${(s.probLoss20 * 100).toFixed(0)}% of paths lose more than a fifth.`;

  return {
    headline: `Ranks #${r.factors.rank} of ${load().rows.length} in the NIFTY 50, led by ${FACTOR_LABELS[best.f].toLowerCase()} (${best.s}) and held back by ${FACTOR_LABELS[worst.f].toLowerCase()} (${worst.s}).`,
    strengths: strengths.length ? strengths : ["No factor ranks in the top 40% of the index."],
    risks: risks.length ? risks : ["No factor ranks in the bottom 40% of the index."],
    valuation: valuationText,
    risk: riskText,
  };
}

export function getReport(symbol: string): Report | null {
  const hit = reports.get(symbol);
  if (hit) return hit;
  const u = load();
  const row = u.rows.find((r) => r.stock.symbol === symbol);
  if (!row) return null;
  const snap = snapshot();
  const { entry, stock } = row;
  const profile = u.profiles.get(symbol)!;
  const risk = riskOf(entry, snap.index.closes);
  const price = entry.price;
  const val = valuation(entry, price, risk.beta, u.sectorPE.get(stock.sector) ?? u.marketPE);
  const sim = simulate(symbol, dailyReturns(entry.closes), price, costOfEquity(risk.beta), val.fairValue);

  // Weekly chart, both series rebased to 100 at the first common point.
  const n = snap.dates.length;
  const first = entry.closes.findIndex((c) => c != null);
  const chart = { dates: [] as string[], stock: [] as number[], index: [] as number[] };
  for (let i = first; i < n; i += i >= n - 6 ? 1 : 5) {
    const c = entry.closes[i];
    if (c == null) continue;
    chart.dates.push(snap.dates[i]);
    chart.stock.push(Math.round(c * 100) / 100);
    chart.index.push(Math.round((snap.index.closes[i] as number) * 100) / 100);
  }

  const composite = profile.composite;
  const upside = val.upside ?? 0;
  const stance: Report["stance"] = composite >= 65 && upside > -0.05 ? "Favorable" : composite <= 35 || upside < -0.2 ? "Cautious" : "Neutral";
  // Confidence reflects data coverage and model agreement, not conviction.
  const coverage = profile.metrics.filter((m) => m.value != null).length / profile.metrics.length;
  const spread = val.fairValue && val.low && val.high ? (val.high - val.low) / val.fairValue : 1;
  const confidence = Math.round(100 * (0.6 * coverage + 0.4 * Math.max(0, 1 - spread)));

  const peers = u.rows
    .filter((r) => r.stock.sector === stock.sector && r.stock.symbol !== symbol)
    .map((r) => ({
      symbol: r.stock.symbol,
      company: r.stock.company,
      composite: u.profiles.get(r.stock.symbol)!.composite,
      upside: u.upsides.get(r.stock.symbol) ?? null,
      y1: trailingReturn(r.entry.closes, 252),
    }))
    .sort((a, b) => b.composite - a.composite);

  const prev = previousClose(entry.closes);
  const base: Omit<Report, "thesis"> = {
    symbol,
    company: stock.company,
    sector: stock.sector,
    industry: entry.fundamentals?.industry ?? null,
    about: entry.fundamentals?.about ?? "",
    website: entry.fundamentals?.website ?? null,
    price,
    previousClose: prev,
    changePct: prev ? price / prev - 1 : null,
    high52: entry.high52,
    low52: entry.low52,
    marketCap: entry.fundamentals?.marketCap ?? null,
    returns: {
      m1: trailingReturn(entry.closes, 21),
      m3: trailingReturn(entry.closes, 63),
      m6: trailingReturn(entry.closes, 126),
      y1: trailingReturn(entry.closes, 252),
      y3: trailingReturn(entry.closes, 756),
    },
    factors: profile,
    risk,
    valuation: val,
    simulation: sim,
    stance,
    confidence,
    peers,
    chart,
    fundamentals: entry.fundamentals,
    annual: entry.annual,
    asOf: snap.dates[n - 1],
    generatedAt: snap.generatedAt,
  };
  const report = { ...base, thesis: thesis(base) };
  reports.set(symbol, report);
  return report;
}

export type ScreenRow = {
  symbol: string;
  company: string;
  sector: string;
  price: number;
  changePct: number | null;
  marketCap: number | null;
  composite: number;
  rank: number;
  scores: FactorProfile["scores"];
  upside: number | null;
  pe: number | null;
  y1: number | null;
  vol: number | null;
  stance: Report["stance"];
  spark: number[];
};

export function screen(): ScreenRow[] {
  return load()
    .rows.map(({ stock, entry }) => {
      const r = getReport(stock.symbol)!;
      const closes = entry.closes.slice(-126).filter((c): c is number => c != null);
      return {
        symbol: stock.symbol,
        company: stock.company,
        sector: stock.sector,
        price: r.price,
        changePct: r.changePct,
        marketCap: r.marketCap,
        composite: r.factors.composite,
        rank: r.factors.rank,
        scores: r.factors.scores,
        upside: r.valuation.upside,
        pe: entry.fundamentals?.trailingPE ?? null,
        y1: r.returns.y1,
        vol: r.risk.vol1y,
        stance: r.stance,
        spark: closes.filter((_, i) => i % 3 === 0 || i === closes.length - 1),
      };
    })
    .sort((a, b) => a.rank - b.rank);
}

export function getBacktest(): BacktestResult {
  if (bt) return bt;
  const snap = snapshot();
  const stocks = Object.fromEntries(load().rows.map((r) => [r.stock.symbol, r.entry.closes]));
  bt = backtest({ dates: snap.dates, index: snap.index.closes, stocks });
  return bt;
}

export function marketSummary() {
  const snap = snapshot();
  const closes = snap.index.closes;
  const last = closes[closes.length - 1] as number;
  const prev = previousClose(closes) ?? last;
  const rows = screen();
  const advancers = rows.filter((r) => (r.changePct ?? 0) > 0).length;
  return {
    level: last,
    changePct: last / prev - 1,
    y1: trailingReturn(closes, 252),
    advancers,
    decliners: rows.length - advancers,
    marketPE: load().marketPE,
    asOf: snap.dates[snap.dates.length - 1],
    generatedAt: snap.generatedAt,
  };
}

export function resolve(query: string): string | null {
  return findStock(query)?.symbol ?? null;
}

export { universe };

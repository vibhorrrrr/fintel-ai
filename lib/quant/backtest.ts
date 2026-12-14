// Walk-forward backtest of the price-based factors (momentum and low risk).
//
// Fundamentals are excluded on purpose: the snapshot only holds today's
// values, and using them historically would leak the future. Each month the
// strategy ranks stocks on information available at that date, holds the top
// N equally weighted for the next month, and pays a one-way cost on turnover.
// The universe is today's NIFTY 50, so results carry survivorship bias; the
// page says so.

import { alignedReturns, mean, spearman, std } from "./stats";

export type BacktestInput = { dates: string[]; index: (number | null)[]; stocks: Record<string, (number | null)[]> };

export type BacktestResult = {
  curve: { date: string; strategy: number; equal: number; index: number }[];
  stats: Record<"strategy" | "equal" | "index", { cagr: number; vol: number; sharpe: number; maxDD: number }>;
  ic: { mean: number; tstat: number; hitRate: number; months: number };
  turnover: number;
  holdings: string[];
  params: { top: number; costBps: number; lookback: number };
};

const MONTH = 21;

function compound(rets: (number | null)[], from: number, to: number): number | null {
  let acc = 1;
  for (let i = from + 1; i <= to; i++) {
    const r = rets[i];
    if (r == null) return null;
    acc *= 1 + r;
  }
  return acc - 1;
}

function signal(rets: (number | null)[], t: number): number | null {
  const mom = compound(rets, t - 252, t - 21);
  const recent = rets.slice(t - 126, t + 1).filter((r): r is number => r != null);
  if (mom == null || recent.length < 100) return null;
  const vol = std(recent) * Math.sqrt(252);
  return mom / Math.max(vol, 0.1); // risk-adjusted momentum
}

function stats(levels: number[], periodsPerYear: number) {
  const rets = levels.slice(1).map((v, i) => v / levels[i] - 1);
  const years = rets.length / periodsPerYear;
  const cagr = levels[levels.length - 1] ** (1 / years) - 1;
  const vol = std(rets) * Math.sqrt(periodsPerYear);
  let peak = levels[0], maxDD = 0;
  for (const v of levels) { peak = Math.max(peak, v); maxDD = Math.min(maxDD, v / peak - 1); }
  return { cagr, vol, sharpe: vol ? (cagr - 0.065) / vol : 0, maxDD };
}

export function backtest(input: BacktestInput, top = 10, costBps = 20): BacktestResult {
  const symbols = Object.keys(input.stocks);
  const rets = Object.fromEntries(symbols.map((s) => [s, alignedReturns(input.stocks[s])]));
  const idxRets = alignedReturns(input.index);
  const start = 252;
  const curve: BacktestResult["curve"] = [{ date: input.dates[start], strategy: 1, equal: 1, index: 1 }];
  let held: string[] = [];
  let strat = 1, equal = 1, index = 1, turnoverSum = 0, rebalances = 0;
  const ics: number[] = [];

  for (let t = start; t + MONTH < input.dates.length; t += MONTH) {
    const scored = symbols
      .map((s) => ({ s, v: signal(rets[s], t), fwd: compound(rets[s], t, t + MONTH) }))
      .filter((x): x is { s: string; v: number; fwd: number } => x.v != null && x.fwd != null);
    if (scored.length < top * 2) continue;

    ics.push(spearman(scored.map((x) => x.v), scored.map((x) => x.fwd)));
    const picks = [...scored].sort((a, b) => b.v - a.v).slice(0, top).map((x) => x.s);
    const changed = picks.filter((s) => !held.includes(s)).length / top;
    turnoverSum += changed;
    rebalances++;
    held = picks;

    const cost = changed * 2 * (costBps / 10_000);
    const fwd = new Map(scored.map((x) => [x.s, x.fwd]));
    strat *= 1 + mean(picks.map((s) => fwd.get(s)!)) - cost;
    equal *= 1 + mean(scored.map((x) => x.fwd));
    index *= 1 + (compound(idxRets, t, t + MONTH) ?? 0);
    curve.push({ date: input.dates[t + MONTH], strategy: strat, equal, index });
  }

  const icMean = mean(ics);
  const series = (k: "strategy" | "equal" | "index") => stats(curve.map((c) => c[k]), 12);
  return {
    curve,
    stats: { strategy: series("strategy"), equal: series("equal"), index: series("index") },
    ic: {
      mean: icMean,
      tstat: (icMean / std(ics)) * Math.sqrt(ics.length),
      hitRate: ics.filter((x) => x > 0).length / ics.length,
      months: ics.length,
    },
    turnover: rebalances ? turnoverSum / rebalances : 0,
    holdings: held,
    params: { top, costBps, lookback: 12 },
  };
}

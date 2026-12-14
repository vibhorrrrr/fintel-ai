// One-year price distribution by stationary block bootstrap.
//
// Historical daily returns are de-meaned and resampled in blocks (mean
// length 10 sessions) so volatility clustering and fat tails survive. The
// drift is replaced by the CAPM cost of equity: the simulation describes
// risk, it does not forecast alpha. Scenario probabilities are the share of
// paths that land in each band, not opinions.

import type { Scenario, Simulation } from "../types";
import { hashString, mean, quantile, rng } from "./stats";

export const BANDS = { bear: -0.1, bull: 0.2 } as const;

export function simulate(
  symbol: string,
  rets: number[],
  price: number,
  annualDrift: number,
  fairValue: number | null,
  { paths = 2000, horizon = 252, block = 10 } = {},
): Simulation {
  const hist = rets.slice(-756);
  const m = mean(hist);
  const logDrift = Math.log(1 + annualDrift) / 252;
  const shocks = hist.map((r) => Math.log(1 + r) - Math.log(1 + m));
  const rand = rng(hashString(symbol));
  const n = shocks.length;
  const step = 10;
  const checkpoints = Math.floor(horizon / step);
  const at: Float64Array[] = Array.from({ length: checkpoints + 1 }, () => new Float64Array(paths));
  const terminal = new Float64Array(paths);

  for (let p = 0; p < paths; p++) {
    let logP = 0;
    let idx = Math.floor(rand() * n);
    at[0][p] = 1;
    for (let t = 1; t <= horizon; t++) {
      if (rand() < 1 / block) idx = Math.floor(rand() * n);
      else idx = (idx + 1) % n;
      logP += shocks[idx] + logDrift;
      if (t % step === 0) at[t / step][p] = Math.exp(logP);
    }
    terminal[p] = Math.exp(logP);
  }

  const fan = at.map((col, k) => {
    const s = col.slice().sort();
    return {
      t: k * step,
      p5: price * quantile(s, 0.05), p25: price * quantile(s, 0.25), p50: price * quantile(s, 0.5),
      p75: price * quantile(s, 0.75), p95: price * quantile(s, 0.95),
    };
  });

  const sorted = Array.from(terminal.slice().sort());
  const q = (x: number) => price * quantile(sorted, x);
  const share = (pred: (x: number) => boolean) => sorted.filter(pred).length / paths;

  const band = (lo: number, hi: number) => sorted.filter((x) => x - 1 >= lo && x - 1 < hi);
  const bear = band(-Infinity, BANDS.bear), base = band(BANDS.bear, BANDS.bull), bull = band(BANDS.bull, Infinity);
  const mid = (xs: number[]) => (xs.length ? xs[Math.floor(xs.length / 2)] : NaN);
  const scenario = (name: Scenario["name"], xs: number[], rule: string): Scenario => ({
    name, rule, probability: xs.length / paths, value: price * mid(xs), change: mid(xs) - 1,
  });

  // Histogram of one-year returns, 5% buckets between -60% and +120%.
  const buckets = new Map<number, number>();
  for (const x of sorted) {
    const b = Math.max(-0.6, Math.min(1.2, Math.floor((x - 1) / 0.05) * 0.05));
    buckets.set(Number(b.toFixed(2)), (buckets.get(Number(b.toFixed(2))) ?? 0) + 1);
  }

  return {
    horizonDays: horizon,
    paths,
    drift: annualDrift,
    fan,
    terminal: { p5: q(0.05), p10: q(0.1), p50: q(0.5), p90: q(0.9), p95: q(0.95) },
    probLoss20: share((x) => x < 0.8),
    probGain: share((x) => x > 1),
    probAboveFair: fairValue ? share((x) => x * price >= fairValue) : null,
    scenarios: [
      scenario("Bear", bear, `Falls more than ${Math.abs(BANDS.bear * 100)}%`),
      scenario("Base", base, `Between ${BANDS.bear * 100}% and +${BANDS.bull * 100}%`),
      scenario("Bull", bull, `Rises more than ${BANDS.bull * 100}%`),
    ],
    histogram: [...buckets.entries()].sort((a, b) => a[0] - b[0]).map(([x, count]) => ({ x, n: count })),
  };
}

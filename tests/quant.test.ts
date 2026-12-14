import { describe, expect, it } from "vitest";
import { annualVol, beta, dailyReturns, drawdown, percentileRanks, quantile, rng, spearman, trailingReturn } from "../lib/quant/stats";
import { costOfEquity, earningsPower, impliedGrowth, valuation } from "../lib/quant/valuation";
import { simulate } from "../lib/quant/montecarlo";
import { backtest } from "../lib/quant/backtest";
import { factorProfiles } from "../lib/quant/factors";
import type { StockEntry } from "../lib/types";

const walk = (n: number, seed: number, drift = 0.0004, vol = 0.015) => {
  const r = rng(seed);
  const out = [100];
  for (let i = 1; i < n; i++) {
    const z = Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
    out.push(out[i - 1] * (1 + drift + vol * z));
  }
  return out;
};

describe("stats", () => {
  it("zeroes corporate-action jumps instead of treating them as crashes", () => {
    expect(dailyReturns([100, 101, 50, 51])).toEqual([0.010000000000000009, 0, 0.020000000000000018]);
  });

  it("measures drawdown from the running peak", () => {
    const dd = drawdown([0.1, -0.5, 0.2]);
    expect(dd.max).toBeCloseTo(-0.5);
    expect(dd.current).toBeCloseTo(0.55 * 1.2 / 1.1 - 1);
  });

  it("recovers a known beta", () => {
    const m = walk(600, 1).map((v, i, a) => (i ? v / a[i - 1] - 1 : null));
    const s = m.map((x) => (x == null ? null : 1.5 * x));
    expect(beta(s, m)).toBeCloseTo(1.5, 6);
  });

  it("ranks ties to the same percentile and skips nulls", () => {
    expect(percentileRanks([1, null, 1, 3])).toEqual([25, null, 25, 100]);
  });

  it("annualises volatility", () => {
    const rets = dailyReturns(walk(2000, 2, 0, 0.01));
    expect(annualVol(rets)).toBeGreaterThan(0.14);
    expect(annualVol(rets)).toBeLessThan(0.18);
  });

  it("interpolates quantiles and computes rank correlation", () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(spearman([1, 2, 3], [10, 20, 1000])).toBeCloseTo(1);
    expect(trailingReturn([100, 110, 121], 2)).toBeCloseTo(0.21);
  });
});

describe("valuation", () => {
  it("is monotone in growth, so reverse DCF inverts it", () => {
    const r = costOfEquity(1);
    expect(earningsPower(50, 0.15, r, 0.2)).toBeGreaterThan(earningsPower(50, 0.05, r, 0.2));
    const price = earningsPower(50, 0.12, r, 0.2);
    expect(impliedGrowth(price, 50, r, 0.2)).toBeCloseTo(0.12, 3);
  });

  it("skips earnings models for loss-makers and weights consensus", () => {
    const entry = {
      closes: [], price: 100, previousClose: 100, high52: null, low52: null, annual: {},
      fundamentals: { trailingEps: -2, forwardEps: -1, targetMean: 130, analysts: 12 },
    } as unknown as StockEntry;
    const v = valuation(entry, 100, 1, 20);
    expect(v.models.find((m) => m.key === "earnings")!.value).toBeNull();
    expect(v.fairValue).toBe(130);
    expect(v.upside).toBeCloseTo(0.3);
  });
});

describe("simulation", () => {
  const rets = dailyReturns(walk(800, 3));

  it("is reproducible per symbol and scenario probabilities sum to one", () => {
    const a = simulate("TCS", rets, 100, 0.12, 110);
    const b = simulate("TCS", rets, 100, 0.12, 110);
    expect(a.terminal).toEqual(b.terminal);
    expect(a.scenarios.reduce((s, x) => s + x.probability, 0)).toBeCloseTo(1);
    expect(a.terminal.p10).toBeLessThan(a.terminal.p50);
    expect(a.terminal.p50).toBeLessThan(a.terminal.p90);
  });

  it("centres the median on the CAPM drift, not the historical mean", () => {
    const hot = dailyReturns(walk(800, 4, 0.004)); // ~170% a year historically
    const s = simulate("X", hot, 100, 0.12, null);
    expect(s.terminal.p50).toBeGreaterThan(95);
    expect(s.terminal.p50).toBeLessThan(125);
  });
});

describe("factors and backtest", () => {
  const dates = Array.from({ length: 700 }, (_, i) => `d${i}`);
  const stocks: Record<string, number[]> = {};
  for (let k = 0; k < 24; k++) stocks[`S${k}`] = walk(700, 10 + k, (k - 12) * 0.0001);
  const index = walk(700, 99);

  it("produces composite ranks 1..N with scores in range", () => {
    const rows = Object.entries(stocks).map(([symbol, closes]) => ({
      symbol, sector: symbol.length % 2 ? "A" : "B",
      entry: { closes, price: closes.at(-1)!, previousClose: null, high52: null, low52: null, fundamentals: null, annual: {} } as StockEntry,
    }));
    const p = factorProfiles(rows, index);
    const ranksSeen = [...p.values()].map((x) => x.rank).sort((a, b) => a - b);
    expect(ranksSeen).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    for (const x of p.values()) {
      expect(x.composite).toBeGreaterThanOrEqual(0);
      expect(x.composite).toBeLessThanOrEqual(100);
      expect(x.scores.value).toBe(50); // no fundamentals means neutral
    }
  });

  it("walks forward without errors and reports sane stats", () => {
    const res = backtest({ dates, index, stocks }, 5);
    expect(res.curve.length).toBeGreaterThan(15);
    expect(res.ic.months).toBe(res.curve.length - 1);
    expect(res.turnover).toBeGreaterThanOrEqual(0);
    expect(res.turnover).toBeLessThanOrEqual(1);
  });
});

// Fair value as the median of independent, deliberately simple models. Each
// is shown to the user with its inputs, so the number is auditable rather
// than an oracle. Models that need positive earnings are skipped otherwise.

import type { Fundamentals, StockEntry, Valuation, ValuationModel } from "../types";
import { cagr } from "./factors";
import { clamp, median } from "./stats";


export const RISK_FREE = 0.068; // ~10y Government of India yield
export const EQUITY_PREMIUM = 0.055; // India equity risk premium
export const TERMINAL_GROWTH = 0.06; // long-run nominal growth, below India nominal GDP (~10%)
export const FADE_YEARS = 10;
/** Ensemble weights. Consensus carries the most weight when it exists because
 *  it embeds information (guidance, segment models) a snapshot cannot. */
export const MODEL_WEIGHTS = { peer: 0.25, earnings: 0.25, consensus: 0.5 } as const;

export function costOfEquity(beta: number | null): number {
  return clamp(RISK_FREE + clamp(beta ?? 1, 0.6, 1.6) * EQUITY_PREMIUM, 0.105, 0.16);
}

/** Blended near-term EPS growth, clamped to a range a five-year forecast can defend. */
export function growthEstimate(f: Fundamentals | null, annual: StockEntry["annual"]): number {
  const candidates = [
    f?.forwardEps && f?.trailingEps && f.trailingEps > 0 ? f.forwardEps / f.trailingEps - 1 : null,
    cagr(annual?.netIncome),
    cagr(annual?.dilutedEPS),
  ].filter((g): g is number => g != null && Number.isFinite(g));
  return clamp(candidates.length ? median(candidates) : 0.08, -0.05, 0.22);
}

/** Two-stage earnings model. Stage one grows EPS at g, fading linearly to
 *  terminal growth over ten years. Distributable earnings use the
 *  fundamental reinvestment identity payout = 1 - g / ROE. */
export function earningsPower(eps: number, g: number, r: number, roe: number | null): number {
  const sustainableRoe = clamp(roe ?? 0.15, 0.12, 0.4);
  let value = 0, e = eps;
  const N = FADE_YEARS;
  for (let t = 1; t <= N; t++) {
    const gt = g + (TERMINAL_GROWTH - g) * ((t - 1) / (N - 1));
    e *= 1 + gt;
    const payout = clamp(1 - gt / sustainableRoe, 0.3, 1);
    value += (e * payout) / (1 + r) ** t;
  }
  const terminalPayout = clamp(1 - TERMINAL_GROWTH / sustainableRoe, 0.3, 1);
  const terminal = (e * (1 + TERMINAL_GROWTH) * terminalPayout) / (r - TERMINAL_GROWTH);
  return value + terminal / (1 + r) ** N;
}

/** Reverse DCF: the constant ten-year growth rate the current price implies
 *  under the same earnings model. Solved by bisection. */
export function impliedGrowth(price: number, eps: number, r: number, roe: number | null): number | null {
  if (eps <= 0) return null;
  let lo = -0.1, hi = 0.6;
  if (earningsPower(eps, hi, r, roe) < price) return hi;
  if (earningsPower(eps, lo, r, roe) > price) return lo;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (earningsPower(eps, mid, r, roe) < price) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

export function valuation(
  entry: StockEntry,
  price: number,
  beta: number | null,
  sectorPE: number | null,
): Valuation {
  const f = entry.fundamentals;
  const r = costOfEquity(beta);
  const g = growthEstimate(f, entry.annual);
  const eps = f?.forwardEps && f.forwardEps > 0 ? f.forwardEps : f?.trailingEps && f.trailingEps > 0 ? f.trailingEps : null;
  const models: ValuationModel[] = [];

  models.push({
    key: "peer",
    label: "Sector multiple",
    value: eps && sectorPE ? eps * sectorPE : null,
    note: eps && sectorPE ? `${eps.toFixed(1)} EPS × ${sectorPE.toFixed(1)}x sector median P/E` : "Needs positive earnings and sector peers",
  });

  models.push({
    key: "earnings",
    label: "Two-stage earnings",
    value: eps ? earningsPower(eps, g, r, f?.roe ?? null) : null,
    note: eps
      ? `${(g * 100).toFixed(1)}% growth fading to ${(TERMINAL_GROWTH * 100).toFixed(0)}% over ${FADE_YEARS} years, discounted at ${(r * 100).toFixed(1)}%`
      : "Needs positive earnings",
  });

  const enoughAnalysts = (f?.analysts ?? 0) >= 3 && f?.targetMean;
  models.push({
    key: "consensus",
    label: "Analyst consensus",
    value: enoughAnalysts ? (f!.targetMean as number) : null,
    note: enoughAnalysts ? `Mean target of ${f!.analysts} analysts` : "Fewer than three analysts cover it",
  });

  const usable = models.filter((m): m is ValuationModel & { value: number } => m.value != null && m.value > 0);
  const values = usable.map((m) => m.value);
  const totalWeight = usable.reduce((a, m) => a + MODEL_WEIGHTS[m.key as keyof typeof MODEL_WEIGHTS], 0);
  const fairValue = usable.length
    ? usable.reduce((a, m) => a + m.value * MODEL_WEIGHTS[m.key as keyof typeof MODEL_WEIGHTS], 0) / totalWeight
    : null;
  return {
    models,
    growth: g,
    impliedGrowth: eps ? impliedGrowth(price, eps, r, f?.roe ?? null) : null,
    fairValue,
    low: values.length ? Math.min(...values) : null,
    high: values.length ? Math.max(...values) : null,
    upside: fairValue ? fairValue / price - 1 : null,
    costOfEquity: r,
  };
}

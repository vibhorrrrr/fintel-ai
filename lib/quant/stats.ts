// Small, dependency-free statistics toolkit used by every model in lib/quant.

export const TRADING_DAYS = 252;

/** Daily returns between consecutive non-null closes. Jumps larger than
 *  `actionLimit` are treated as unadjusted corporate actions (demergers,
 *  special dividends) and zeroed so they do not masquerade as crashes. */
export function dailyReturns(closes: (number | null)[], actionLimit = 0.3): number[] {
  const out: number[] = [];
  let prev: number | null = null;
  for (const c of closes) {
    if (c == null || !Number.isFinite(c) || c <= 0) continue;
    if (prev != null) {
      const r = c / prev - 1;
      out.push(Math.abs(r) > actionLimit ? 0 : r);
    }
    prev = c;
  }
  return out;
}

/** Returns aligned to the calendar (null where either end is missing). */
export function alignedReturns(closes: (number | null)[], actionLimit = 0.3): (number | null)[] {
  const out: (number | null)[] = [null];
  for (let i = 1; i < closes.length; i++) {
    const a = closes[i - 1], b = closes[i];
    if (a == null || b == null || a <= 0) { out.push(null); continue; }
    const r = b / a - 1;
    out.push(Math.abs(r) > actionLimit ? 0 : r);
  }
  return out;
}

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

export function std(xs: number[]): number {
  if (xs.length < 2) return NaN;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

export function quantile(sorted: ArrayLike<number>, q: number): number {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function median(xs: number[]): number {
  return quantile([...xs].sort((a, b) => a - b), 0.5);
}

export const annualVol = (rets: number[]) => std(rets) * Math.sqrt(TRADING_DAYS);

/** Compounded return over the last `days` sessions of a close series, or null. */
export function trailingReturn(closes: (number | null)[], days: number, skip = 0): number | null {
  const end = closes.length - 1 - skip;
  const start = end - days;
  if (start < 0) return null;
  const a = closes[start], b = closes[end];
  if (a == null || b == null || a <= 0) return null;
  // Rebuild from filtered returns so corporate-action gaps do not distort.
  const rets = dailyReturns(closes.slice(start, end + 1));
  return rets.reduce((acc, r) => acc * (1 + r), 1) - 1;
}

/** Max drawdown (negative number) and current drawdown from peak. */
export function drawdown(rets: number[]): { max: number; current: number } {
  let level = 1, peak = 1, max = 0;
  for (const r of rets) {
    level *= 1 + r;
    peak = Math.max(peak, level);
    max = Math.min(max, level / peak - 1);
  }
  return { max, current: level / peak - 1 };
}

/** OLS beta of a against b over pairs where both are present. */
export function beta(a: (number | null)[], b: (number | null)[]): number | null {
  const xs: number[] = [], ys: number[] = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] != null && b[i] != null) { ys.push(a[i] as number); xs.push(b[i] as number); }
  }
  if (xs.length < 60) return null;
  const mx = mean(xs), my = mean(ys);
  let cov = 0, vx = 0;
  for (let i = 0; i < xs.length; i++) { cov += (xs[i] - mx) * (ys[i] - my); vx += (xs[i] - mx) ** 2; }
  return vx ? cov / vx : null;
}

/** Percentile rank in [0, 100] of every finite value; non-finite get null. */
export function percentileRanks(values: (number | null)[]): (number | null)[] {
  const idx = values
    .map((v, i) => [v, i] as const)
    .filter(([v]) => v != null && Number.isFinite(v)) as [number, number][];
  idx.sort((x, y) => x[0] - y[0]);
  const out: (number | null)[] = values.map(() => null);
  const n = idx.length;
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && idx[j + 1][0] === idx[i][0]) j++;
    const rank = n === 1 ? 50 : (((i + j) / 2) / (n - 1)) * 100;
    for (let k = i; k <= j; k++) out[idx[k][1]] = rank;
    i = j + 1;
  }
  return out;
}

export function ranks(xs: number[]): number[] {
  return percentileRanks(xs) as number[];
}

export function pearson(a: number[], b: number[]): number {
  const ma = mean(a), mb = mean(b);
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

export const spearman = (a: number[], b: number[]) => pearson(ranks(a), ranks(b));

/** mulberry32: tiny seeded PRNG so simulations are reproducible per symbol. */
export function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

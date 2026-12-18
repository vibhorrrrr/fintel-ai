export interface RidgeHorizon {
  month: number;
  sortedZ: Float32Array;
  kde: Float32Array;
  z5: number;
  z50: number;
  z95: number;
}

export interface RidgelineParams {
  sigma: number;
  mu: number;
}

export interface RidgelineModel {
  seed: number;
  pathsCount: number;
  horizons: RidgeHorizon[]; // 12 entries: month 1..12
  pRef: number; // Peak density of the index's 12-month ridge
}

export const INDEX_DEFAULTS: RidgelineParams = {
  sigma: 0.15,
  mu: 0.08,
};

const GRID_POINTS = 181;
const Z_MIN = -4.5;
const Z_MAX = 4.5;
const Z_STEP = (Z_MAX - Z_MIN) / (GRID_POINTS - 1);

const modelCache = new Map<string, RidgelineModel>();

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function computeKDE(sortedZ: Float32Array): Float32Array {
  const n = sortedZ.length;
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const z = sortedZ[i];
    sum += z;
    sumSq += z * z;
  }
  const mean = sum / n;
  const variance = Math.max(1e-6, sumSq / n - mean * mean);
  const std = Math.sqrt(variance);
  const q25 = sortedZ[Math.floor(0.25 * (n - 1))];
  const q75 = sortedZ[Math.floor(0.75 * (n - 1))];
  const iqr = Math.max(1e-6, q75 - q25);
  const bw = 0.9 * Math.min(std, iqr / 1.34) * Math.pow(n, -0.2);
  const invBw = 1 / bw;
  const norm = 1 / (n * bw * Math.sqrt(2 * Math.PI));

  const kde = new Float32Array(GRID_POINTS);
  const cutoff = 4.0 * bw;

  for (let g = 0; g < GRID_POINTS; g++) {
    const zg = Z_MIN + g * Z_STEP;
    // Binary search lower bound for zg - cutoff
    let lo = 0;
    let hi = n - 1;
    const targetLo = zg - cutoff;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (sortedZ[mid] < targetLo) lo = mid + 1;
      else hi = mid;
    }

    let acc = 0;
    const targetHi = zg + cutoff;
    for (let i = lo; i < n; i++) {
      const zi = sortedZ[i];
      if (zi > targetHi) break;
      const d = (zg - zi) * invBw;
      acc += Math.exp(-0.5 * d * d);
    }
    kde[g] = acc * norm;
  }

  return kde;
}

export function getRidgelineModel(seedInput?: string): RidgelineModel {
  const key = seedInput || "__default__";
  const cached = modelCache.get(key);
  if (cached) return cached;

  const seed = seedInput ? hashString(seedInput) : 0x5f3759df;
  const rand = mulberry32(seed);

  const pathsCount = 2000;
  const steps = 252;
  const alpha = 0.08;
  const beta = 0.90;
  const omega = 1 - alpha - beta; // long-run variance = 1
  const tNorm = 1 / Math.SQRT2;
  const twoPi = Math.PI * 2;

  // Store standardized cumulative return / sqrt(21*m) for m = 1..12
  const monthArrays = Array.from({ length: 12 }, () => new Float32Array(pathsCount));

  for (let p = 0; p < pathsCount; p++) {
    let cum = 0;
    let v = 1;
    let nextMonth = 1;

    for (let s = 1; s <= steps; s++) {
      const u1 = Math.max(1e-7, rand());
      const u2 = rand();
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(twoPi * u2);

      const u3 = Math.max(1e-7, rand());
      const u4 = Math.max(1e-7, rand());
      const chi2 = -2 * Math.log(u3 * u4);
      const tShock = (z / Math.sqrt(chi2 * 0.25)) * tNorm;

      const eps = Math.sqrt(v) * tShock;
      cum += eps;
      v = omega + alpha * eps * eps + beta * v;

      if (s === nextMonth * 21) {
        monthArrays[nextMonth - 1][p] = cum / Math.sqrt(s);
        nextMonth++;
      }
    }
  }

  const horizons: RidgeHorizon[] = monthArrays.map((arr, idx) => {
    arr.sort();
    const kde = computeKDE(arr);
    const n = arr.length;
    return {
      month: idx + 1,
      sortedZ: arr,
      kde,
      z5: arr[Math.floor(0.05 * (n - 1))],
      z50: arr[Math.floor(0.50 * (n - 1))],
      z95: arr[Math.floor(0.95 * (n - 1))],
    };
  });

  // P_ref = peak density of the index's 12-month ridge
  const h12 = horizons[11];
  let maxG12 = 0;
  for (let g = 0; g < GRID_POINTS; g++) {
    if (h12.kde[g] > maxG12) maxG12 = h12.kde[g];
  }
  const pRef = maxG12 / INDEX_DEFAULTS.sigma;

  const model: RidgelineModel = {
    seed,
    pathsCount,
    horizons,
    pRef,
  };
  modelCache.set(key, model);
  return model;
}

export function projectX(month: number, z: number, params: RidgelineParams = INDEX_DEFAULTS): number {
  const t = month / 12;
  return params.mu * t + params.sigma * Math.sqrt(t) * z;
}

export function densityAt(
  model: RidgelineModel,
  month: number,
  x: number,
  params: RidgelineParams = INDEX_DEFAULTS,
): number {
  const h = model.horizons[month - 1];
  const t = month / 12;
  const scale = params.sigma * Math.sqrt(t);
  const z = (x - params.mu * t) / scale;
  if (z <= Z_MIN || z >= Z_MAX) return 0;

  const pos = (z - Z_MIN) / Z_STEP;
  const i0 = Math.floor(pos);
  const i1 = Math.min(GRID_POINTS - 1, i0 + 1);
  const frac = pos - i0;
  const gz = h.kde[i0] * (1 - frac) + h.kde[i1] * frac;
  return gz / scale;
}

export function chanceAbove(
  model: RidgelineModel,
  month: number,
  targetLogRet: number,
  params: RidgelineParams = INDEX_DEFAULTS,
): number {
  const h = model.horizons[month - 1];
  const t = month / 12;
  const zTarget = (targetLogRet - params.mu * t) / (params.sigma * Math.sqrt(t));
  const arr = h.sortedZ;
  const n = arr.length;

  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid] <= zTarget) lo = mid + 1;
    else hi = mid;
  }
  return (n - lo) / n;
}

export function interval90(
  model: RidgelineModel,
  month: number,
  params: RidgelineParams = INDEX_DEFAULTS,
): { low: number; high: number } {
  const h = model.horizons[month - 1];
  return {
    low: projectX(month, h.z5, params),
    high: projectX(month, h.z95, params),
  };
}

export function median(
  model: RidgelineModel,
  month: number,
  params: RidgelineParams = INDEX_DEFAULTS,
): number {
  const h = model.horizons[month - 1];
  return projectX(month, h.z50, params);
}

/** Convert log-return to price change % with true minus sign (−). */
export function formatPctFromLog(logRet: number, signed = true): string {
  const pct = (Math.exp(logRet) - 1) * 100;
  const rounded = Math.round(pct);
  if (rounded === 0) return "0%";
  if (rounded < 0) return `\u2212${Math.abs(rounded)}%`;
  return signed ? `+${rounded}%` : `${rounded}%`;
}

/** Estimate annualized volatility from a daily closing price series.
 *  Silently returns null if the series is not daily or has < 20 closes. */
export function estimateSigmaFromSeries(
  series: number[] | undefined,
  isDaily = false,
): { sigma: number; sessions: number } | null {
  if (!isDaily || !series || series.length < 20) return null;

  const returns: number[] = [];
  for (let i = 1; i < series.length; i++) {
    const prev = series[i - 1];
    const curr = series[i];
    if (!Number.isFinite(prev) || !Number.isFinite(curr) || prev <= 0 || curr <= 0) {
      return null;
    }
    returns.push(Math.log(curr / prev));
  }
  if (returns.length < 19) return null;

  let sum = 0;
  for (let i = 0; i < returns.length; i++) sum += returns[i];
  const mean = sum / returns.length;
  let sq = 0;
  for (let i = 0; i < returns.length; i++) {
    const d = returns[i] - mean;
    sq += d * d;
  }
  const stdev = Math.sqrt(sq / (returns.length - 1));
  const rawAnn = stdev * Math.sqrt(252);
  const clamped = Math.max(0.10, Math.min(0.45, rawAnn));
  const blended = 0.5 * clamped + 0.5 * INDEX_DEFAULTS.sigma;
  return { sigma: blended, sessions: series.length };
}

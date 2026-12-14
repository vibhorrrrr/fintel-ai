export type Fundamentals = {
  marketCap: number | null;
  trailingPE: number | null;
  forwardPE: number | null;
  priceToBook: number | null;
  trailingEps: number | null;
  forwardEps: number | null;
  bookValue: number | null;
  roe: number | null;
  roa: number | null;
  profitMargin: number | null;
  operatingMargin: number | null;
  revenueGrowth: number | null;
  earningsGrowth: number | null;
  debtToEquity: number | null;
  currentRatio: number | null;
  freeCashflow: number | null;
  totalRevenue: number | null;
  dividendYield: number | null;
  payoutRatio: number | null;
  beta: number | null;
  targetMean: number | null;
  targetHigh: number | null;
  targetLow: number | null;
  analysts: number | null;
  recommendation: number | null;
  industry: string | null;
  website: string | null;
  employees: number | null;
  about: string;
};

export type SeriesEntry = {
  closes: (number | null)[];
  price: number;
  previousClose: number | null;
  high52: number | null;
  low52: number | null;
  avgVolume?: number | null;
};

export type StockEntry = SeriesEntry & {
  fundamentals: Fundamentals | null;
  annual: Partial<Record<"totalRevenue" | "netIncome" | "dilutedEPS" | "freeCashFlow", [string, number][]>>;
};

export type Snapshot = {
  generatedAt: string;
  source: string;
  dates: string[];
  index: SeriesEntry & { symbol: string };
  stocks: Record<string, StockEntry>;
};

export const FACTORS = ["value", "quality", "growth", "momentum", "lowRisk"] as const;
export type Factor = (typeof FACTORS)[number];

export type Metric = { key: string; label: string; factor: Factor; value: number | null; pct: number | null; format: "pct" | "x" | "num" };

export type FactorProfile = {
  symbol: string;
  scores: Record<Factor, number>;
  composite: number;
  rank: number;
  sectorRank: number;
  sectorSize: number;
  metrics: Metric[];
};

export type Risk = {
  vol1y: number;
  beta: number | null;
  maxDrawdown3y: number;
  currentDrawdown: number;
  var95: number;
  level: "Low" | "Moderate" | "High";
};

export type ValuationModel = { key: string; label: string; value: number | null; note: string };

export type Valuation = {
  models: ValuationModel[];
  fairValue: number | null;
  low: number | null;
  high: number | null;
  upside: number | null;
  costOfEquity: number;
  growth: number;
  impliedGrowth: number | null;
};

export type Scenario = { name: "Bear" | "Base" | "Bull"; probability: number; value: number; change: number; rule: string };

export type Simulation = {
  horizonDays: number;
  paths: number;
  drift: number;
  fan: { t: number; p5: number; p25: number; p50: number; p75: number; p95: number }[];
  terminal: { p5: number; p10: number; p50: number; p90: number; p95: number };
  probLoss20: number;
  probGain: number;
  probAboveFair: number | null;
  scenarios: Scenario[];
  histogram: { x: number; n: number }[];
};

export type Report = {
  symbol: string;
  company: string;
  sector: string;
  industry: string | null;
  about: string;
  website: string | null;
  price: number;
  previousClose: number | null;
  changePct: number | null;
  high52: number | null;
  low52: number | null;
  marketCap: number | null;
  returns: { m1: number | null; m3: number | null; m6: number | null; y1: number | null; y3: number | null };
  factors: FactorProfile;
  risk: Risk;
  valuation: Valuation;
  simulation: Simulation;
  stance: "Favorable" | "Neutral" | "Cautious";
  confidence: number;
  thesis: { headline: string; strengths: string[]; risks: string[]; valuation: string; risk: string };
  peers: { symbol: string; company: string; composite: number; upside: number | null; y1: number | null }[];
  chart: { dates: string[]; stock: number[]; index: number[] };
  fundamentals: Fundamentals | null;
  annual: StockEntry["annual"];
  asOf: string;
  generatedAt: string;
};

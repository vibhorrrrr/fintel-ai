// Deterministic, report-grounded answers. Used when no Claude key is set, and
// as the fallback when the API call fails.

import type { Report } from "./types";
import { FACTOR_LABELS } from "./quant/factors";
import { FACTORS } from "./types";
import { pct, rupees } from "./format";

export function ruleAnswer(r: Report, question: string): string {
  const q = question.toLowerCase();
  const v = r.valuation, s = r.simulation;
  const bear = s.scenarios[0], bull = s.scenarios[2];

  if (/bear|downside|worst|lose|crash/.test(q))
    return `${Math.round(bear.probability * 100)}% of ${s.paths.toLocaleString("en-IN")} simulated one-year paths fall more than 10%, with a median of ${rupees(bear.value)} (${pct(bear.change, 0, true)}) inside that band. ${Math.round(s.probLoss20 * 100)}% lose more than a fifth. The 3-year max drawdown was ${pct(r.risk.maxDrawdown3y, 0)}. Weakest areas: ${r.thesis.risks.join(" ")}`;
  if (/bull|upside|best|target/.test(q))
    return `${Math.round(bull.probability * 100)}% of simulated paths rise more than 20%, with a median of ${rupees(bull.value)} (${pct(bull.change, 0, true)}) in that band. The fair-value blend is ${rupees(v.fairValue)} (${pct(v.upside, 1, true)}); analysts' high target is ${rupees(r.fundamentals?.targetHigh)}.`;
  if (/expensive|cheap|valu|fair|price|worth|p\/e|pe /.test(q)) {
    const priced = v.impliedGrowth != null ? ` The current price implies about ${pct(v.impliedGrowth)} annual earnings growth fading over ten years, against an estimated ${pct(v.growth)}.` : "";
    return `${r.thesis.valuation}${priced} ${v.models.map((m) => `${m.label}: ${rupees(m.value)} (${m.note}).`).join(" ")}`;
  }
  if (/risk|volatil|beta|safe/.test(q))
    return `Annual volatility is ${pct(r.risk.vol1y, 0)} (${r.risk.level.toLowerCase()} for the index), beta ${r.risk.beta?.toFixed(2) ?? "n/a"}, and a typical bad day (5th percentile) is ${pct(r.risk.var95, 1)}. ${r.thesis.risk}`;
  if (/peer|compar|sector|vs|versus|better/.test(q)) {
    const top = r.peers.slice(0, 3).map((p) => `${p.symbol} (${p.composite})`).join(", ");
    return `${r.symbol} ranks #${r.factors.sectorRank} of ${r.factors.sectorSize} in ${r.sector} with a score of ${r.factors.composite}. ${top ? `Highest-scoring peers: ${top}.` : "It has no sector peers in the index."}`;
  }
  if (/momentum|trend|chart|perform|return/.test(q))
    return `Returns: 1M ${pct(r.returns.m1, 1, true)}, 6M ${pct(r.returns.m6, 1, true)}, 1Y ${pct(r.returns.y1, 1, true)}, 3Y ${pct(r.returns.y3, 1, true)}. Momentum scores ${r.factors.scores.momentum}/100 against the index.`;
  const parts = FACTORS.map((f) => `${FACTOR_LABELS[f].toLowerCase()} ${r.factors.scores[f]}`).join(", ");
  return `${r.thesis.headline} Factor percentiles: ${parts}. The composite weights quality and momentum 25% each, value 20%, growth and low risk 15% each, and is re-ranked to a 0-100 percentile.`;
}

/** Compact, number-dense context for the model. */
export function reportContext(r: Report) {
  return {
    symbol: r.symbol, company: r.company, sector: r.sector, asOf: r.asOf, price: r.price,
    score: r.factors.composite, rank: r.factors.rank, stance: r.stance, confidence: r.confidence,
    factors: r.factors.scores,
    metrics: r.factors.metrics.map((m) => ({ metric: m.label, value: m.value, percentile: m.pct })),
    valuation: { fairValue: r.valuation.fairValue, upside: r.valuation.upside, models: r.valuation.models, costOfEquity: r.valuation.costOfEquity, growthEstimate: r.valuation.growth, impliedGrowth: r.valuation.impliedGrowth },
    simulation: { paths: s(r).paths, terminal: r.simulation.terminal, scenarios: r.simulation.scenarios, probLoss20: r.simulation.probLoss20, probAboveFair: r.simulation.probAboveFair },
    risk: r.risk, returns: r.returns, thesis: r.thesis,
    peers: r.peers.slice(0, 6),
    fundamentals: r.fundamentals ? { ...r.fundamentals, about: undefined } : null,
  };
}
const s = (r: Report) => r.simulation;

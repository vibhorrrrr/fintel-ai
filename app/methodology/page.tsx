import type { Metadata } from "next";
import { METRICS, FACTOR_LABELS, WEIGHTS } from "@/lib/quant/factors";
import { EQUITY_PREMIUM, FADE_YEARS, MODEL_WEIGHTS, RISK_FREE, TERMINAL_GROWTH } from "@/lib/quant/valuation";
import { BANDS } from "@/lib/quant/montecarlo";
import { FACTORS } from "@/lib/types";
import { REPO } from "@/components/chrome";

export const metadata: Metadata = { title: "Methodology", description: "How Fintel scores, values and stress-tests NIFTY 50 stocks." };

const pc = (x: number) => `${(x * 100).toFixed(1).replace(/\.0$/, "")}%`;

export default function Methodology() {
  return (
    <div className="wrap" style={{ paddingTop: 40, paddingBottom: 60, maxWidth: 900 }}>
      <span className="eyebrow">Methodology</span>
      <h1 className="h-sec" style={{ fontSize: 34, letterSpacing: "-0.035em", margin: "8px 0 16px" }}>How every number is made</h1>
      <div className="prose">
        <p>Fintel is deterministic: the same snapshot always produces the same report. There are no hand-written scores, no hidden overrides, and every input is listed below. The code is open on <a className="accent" href={REPO} target="_blank" rel="noreferrer">GitHub</a>.</p>
      </div>

      <section className="panel pad" style={{ marginTop: 24 }}>
        <h2 className="h-sec">1. Data</h2>
        <div className="prose" style={{ marginTop: 10 }}>
          <p>A script pulls five years of adjusted daily closes for the fifty constituents and the index, plus valuation multiples, margins, growth, analyst targets and annual statements, from Yahoo Finance. A scheduled GitHub Action refreshes it every weekday after the NSE close and commits the result, which redeploys the site. Pages show a live quote, polled once a minute, on top of that snapshot.</p>
          <p>Daily moves larger than 30% are treated as unadjusted corporate actions (demergers, for example) and zeroed rather than counted as crashes.</p>
        </div>
      </section>

      <section className="panel pad" style={{ marginTop: 16 }}>
        <h2 className="h-sec">2. Factor score</h2>
        <div className="prose" style={{ marginTop: 10 }}>
          <p>Each metric becomes a percentile rank across the index, oriented so higher is better. Sector-relative metrics blend the index rank 50/50 with the rank inside the sector (when the sector has three or more members). A factor is the mean of its metric percentiles, with missing metrics scored 50. The composite is a weighted mean, re-ranked to a 0-100 percentile so a score of 80 means &ldquo;ahead of 80% of the NIFTY 50&rdquo;.</p>
        </div>
        <table className="data" style={{ marginTop: 8 }}>
          <thead><tr><th>Factor</th><th className="r">Weight</th><th>Metrics</th></tr></thead>
          <tbody>
            {FACTORS.map((f) => (
              <tr key={f}>
                <td>{FACTOR_LABELS[f]}</td>
                <td className="r num">{pc(WEIGHTS[f])}</td>
                <td className="muted">{METRICS.filter((m) => m.factor === f).map((m) => `${m.label}${m.higherIsBetter ? "" : " (lower is better)"}${m.sectorRelative ? " (sector-relative)" : ""}`).join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="prose" style={{ marginTop: 14 }}>
          <p>Stance: <b>Favorable</b> when the composite is 65 or above and fair value is no more than 5% below the price; <b>Cautious</b> when it is 35 or below or fair value is more than 20% below; otherwise <b>Neutral</b>.</p>
        </div>
      </section>

      <section className="panel pad" style={{ marginTop: 16 }}>
        <h2 className="h-sec">3. Fair value</h2>
        <div className="prose" style={{ marginTop: 10 }}>
          <p><b>Sector multiple:</b> forward EPS (trailing if forward is missing) times the sector&apos;s median P/E. Sectors with fewer than three members borrow half their multiple from the index median.</p>
          <p><b>Ten-year earnings model:</b> EPS grows at a blended estimate (the median of forward/trailing EPS growth and three-year income and EPS CAGRs, clamped to −5%…22%), fading linearly to {pc(TERMINAL_GROWTH)} over {FADE_YEARS} years. Each year distributes EPS × (1 − g/ROE), floored at 30%, and the tail is a Gordon growth value. The discount rate is {pc(RISK_FREE)} + β × {pc(EQUITY_PREMIUM)}, clamped to 10.5%…16%.</p>
          <p><b>Analyst consensus:</b> the mean target, used only when at least three analysts cover the stock.</p>
          <p>Fair value is the weighted mean of the models that run (consensus {pc(MODEL_WEIGHTS.consensus)}, the other two {pc(MODEL_WEIGHTS.peer)} each). The <b>reverse DCF</b> solves the earnings model for the growth rate that reproduces today&apos;s price.</p>
        </div>
      </section>

      <section className="panel pad" style={{ marginTop: 16 }}>
        <h2 className="h-sec">4. Scenarios and risk</h2>
        <div className="prose" style={{ marginTop: 10 }}>
          <p>Two thousand one-year paths come from a stationary block bootstrap of the last three years of daily log returns (mean block of ten sessions), de-meaned and re-centred on the CAPM cost of equity. Bear is a fall of more than {pc(-BANDS.bear)}, bull a rise of more than {pc(BANDS.bull)}, base everything between; each probability is the share of paths in its band. The simulation is seeded by ticker, so a report never changes between page loads.</p>
          <p>Volatility is annualised from one year of daily returns, beta is a two-year OLS against the index, and value at risk is the 5th percentile daily return.</p>
        </div>
      </section>

      <section className="panel pad" style={{ marginTop: 16 }}>
        <h2 className="h-sec">5. Limits</h2>
        <ul className="list" style={{ marginTop: 12 }}>
          <li>Fundamentals are vendor aggregates, not audited filings. They can lag results or misclassify one-off items.</li>
          <li>EPS-based models misprice insurers, holding companies and businesses with negative earnings. The ensemble drops models that cannot run, but read those valuations with care.</li>
          <li>The backtest covers price factors only and uses today&apos;s index membership.</li>
          <li>Nothing here is investment advice. Fintel is not a SEBI-registered adviser or research analyst.</li>
        </ul>
      </section>
    </div>
  );
}

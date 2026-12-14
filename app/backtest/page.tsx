import type { Metadata } from "next";
import Link from "next/link";
import { LineChart } from "@/components/charts";
import { getBacktest } from "@/lib/research";
import { dateLabel, pct } from "@/lib/format";

export const metadata: Metadata = { title: "Factor backtest", description: "Walk-forward test of risk-adjusted momentum on the NIFTY 50." };

export default function BacktestPage() {
  const bt = getBacktest();
  const rows = [
    { key: "strategy", label: "Momentum top 10", color: "var(--accent)" },
    { key: "equal", label: "Equal-weight NIFTY 50", color: "var(--muted)" },
    { key: "index", label: "NIFTY 50 index", color: "var(--blue)" },
  ] as const;
  const first = bt.curve[0].date, last = bt.curve[bt.curve.length - 1].date;
  const t = bt.ic.tstat;

  return (
    <div className="wrap" style={{ paddingTop: 40, paddingBottom: 60 }}>
      <span className="eyebrow">Backtest · {dateLabel(first)} to {dateLabel(last)}</span>
      <h1 className="h-sec" style={{ fontSize: 34, letterSpacing: "-0.035em", margin: "8px 0 10px" }}>Does the momentum factor work here?</h1>
      <p className="prose" style={{ marginTop: 0 }}>
        Each month the strategy ranks every stock on 12-1 month return divided by six-month volatility, using only data
        available on that date, holds the top {bt.params.top} equally weighted for the next month, and pays{" "}
        {bt.params.costBps} bps on every trade. Fundamentals are not tested, because the snapshot has no point-in-time
        history and using today&apos;s numbers would leak the future.
      </p>

      <div className="panel pad" style={{ marginTop: 20 }}>
        <LineChart
          dates={bt.curve.map((c) => c.date)}
          height={320}
          area={false}
          fmt="multiple"
          series={rows.map((r) => ({ name: r.label, color: r.color, values: bt.curve.map((c) => c[r.key]), width: r.key === "strategy" ? 2.4 : 1.5, dash: r.key === "equal" ? "4 4" : undefined }))}
        />
        <div className="legend" style={{ marginTop: 8 }}>
          {rows.map((r) => <span key={r.key}><i style={{ background: r.color }} />{r.label}</span>)}
        </div>
      </div>

      <div className="two" style={{ marginTop: 20 }}>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Portfolio</th><th className="r">CAGR</th><th className="r">Volatility</th><th className="r">Sharpe</th><th className="r">Max drawdown</th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const s = bt.stats[r.key];
                return (
                  <tr key={r.key}>
                    <td><span style={{ color: r.color }}>●</span> {r.label}</td>
                    <td className="r num">{pct(s.cagr)}</td>
                    <td className="r num">{pct(s.vol)}</td>
                    <td className="r num">{s.sharpe.toFixed(2)}</td>
                    <td className="r num down">{pct(s.maxDD)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="panel pad grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <div className="stat"><span className="label">Mean information coefficient</span><span className="value">{bt.ic.mean.toFixed(3)}</span><span className="sub">rank corr. of signal vs next month</span></div>
          <div className="stat"><span className="label">IC t-statistic</span><span className="value">{t.toFixed(2)}</span><span className="sub">{Math.abs(t) >= 2 ? "significant at ~5%" : "not significant at 5%"}</span></div>
          <div className="stat"><span className="label">Months IC &gt; 0</span><span className="value">{pct(bt.ic.hitRate, 0)}</span><span className="sub">of {bt.ic.months} rebalances</span></div>
          <div className="stat"><span className="label">Monthly turnover</span><span className="value">{pct(bt.turnover, 0)}</span><span className="sub">of the portfolio replaced</span></div>
        </div>
      </div>

      <div className="panel pad" style={{ marginTop: 20 }}>
        <h2 className="h-sec" style={{ marginBottom: 10 }}>Read this before trusting it</h2>
        <ul className="list">
          <li>Survivorship bias: the universe is today&apos;s NIFTY 50, so stocks that dropped out of the index over the period are missing. This flatters every column, the strategy most.</li>
          <li>About {Math.round(bt.ic.months / 12)} years and {bt.ic.months} monthly bets is a short sample. A t-statistic under 2 means the edge could be noise.</li>
          <li>The risk-free rate in the Sharpe ratio is 6.5%. Returns exclude dividends for all three portfolios and taxes for the strategy.</li>
          <li>
            <span>
              Current holdings, from the last rebalance:
              <span style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                {bt.holdings.map((s) => (
                  <Link key={s} className="chip mono" href={`/stock/${encodeURIComponent(s)}`} style={{ color: "var(--accent)" }}>{s}</Link>
                ))}
              </span>
            </span>
          </li>
        </ul>
      </div>
    </div>
  );
}

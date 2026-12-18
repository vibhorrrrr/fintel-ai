import Link from "next/link";
import { LineChart } from "@/components/charts";
import { Hero } from "@/components/hero/Hero";
import { getBacktest, marketSummary, screen, universe } from "@/lib/research";
import { dateLabel, pct, tone } from "@/lib/format";

export default function Home() {
  const m = marketSummary();
  const rows = screen();
  const top = rows.slice(0, 6);
  const bt = getBacktest();
  const items = universe.map(({ symbol, company, sector, aliases }) => ({ symbol, company, sector, aliases }));
  const s = bt.stats;

  return (
    <>
      <Hero asOfLabel={dateLabel(m.asOf)} asOfRaw={m.asOf} items={items} top={top} />

      <section className="wrap">
        <div className="strip">
          <div className="stat"><span className="label">One-year return</span><span className={`value ${tone(m.y1)}`}>{pct(m.y1, 1, true).replace("-", "\u2212")}</span><span className="sub">price index</span></div>
          <div className="stat"><span className="label">Breadth</span><span className="value">{m.advancers}<span className="faint"> / {m.advancers + m.decliners}</span></span><span className="sub">constituents up on the day</span></div>
          <div className="stat"><span className="label">Median P/E</span><span className="value">{m.marketPE.toFixed(1)}x</span><span className="sub">forward where available</span></div>
          <div className="stat"><span className="label">Universe</span><span className="value">{universe.length}</span><span className="sub">NIFTY 50 constituents</span></div>
        </div>
      </section>

      <section className="wrap" style={{ paddingTop: 40 }}>
        <div className="feature">
          <div>
            <span className="sec-kicker">Rank</span>
            <h3>Five factors, scored against the index</h3>
          </div>
          <p className="prose">
            Value, quality, growth, momentum and low risk are built from fifteen metrics, each converted to a percentile
            across the NIFTY 50. Valuation is also compared within the sector, so a bank is not penalised for trading
            below a software company. Missing data scores neutral instead of quietly reading as a signal.
          </p>
        </div>
        <div className="feature">
          <div>
            <span className="sec-kicker">Value</span>
            <h3>Three models, shown side by side</h3>
          </div>
          <p className="prose">
            A sector multiple, a ten-year earnings model that respects the payout = 1 − g/ROE reinvestment identity,
            and analyst consensus are blended into a fair value. A reverse DCF then tells you the growth rate the
            current price already assumes, which is often the more useful question.
          </p>
        </div>
        <div className="feature">
          <div>
            <span className="sec-kicker">Stress</span>
            <h3>Scenarios with measured probabilities</h3>
          </div>
          <p className="prose">
            Two thousand one-year paths are drawn by block-bootstrapping three years of the stock&apos;s own daily returns,
            keeping its fat tails and volatility clustering. Bull, base and bear are the share of paths that land in
            each band, not numbers someone typed in.
          </p>
        </div>
        <div className="feature">
          <div>
            <span className="sec-kicker">Test</span>
            <h3>A backtest that admits its limits</h3>
            <p className="muted" style={{ marginTop: 12, fontSize: 14 }}>
              Strategy CAGR <b className="num accent">{pct(s.strategy.cagr)}</b> vs NIFTY <b className="num">{pct(s.index.cagr)}</b>, Sharpe {s.strategy.sharpe.toFixed(2)} vs {s.index.sharpe.toFixed(2)}.
            </p>
            <Link href="/backtest" className="text-link">Open the backtest</Link>
          </div>
          <div className="panel pad">
            <LineChart
              dates={bt.curve.map((c) => c.date)}
              height={240}
              area={false}
              fmt="multiple"
              series={[
                { name: "Momentum top 10", color: "var(--signal)", values: bt.curve.map((c) => c.strategy), width: 2.2 },
                { name: "Equal weight", color: "var(--ink-3)", values: bt.curve.map((c) => c.equal), dash: "4 4" },
                { name: "NIFTY 50", color: "var(--blue)", values: bt.curve.map((c) => c.index) },
              ]}
            />
          </div>
        </div>
      </section>
    </>
  );
}

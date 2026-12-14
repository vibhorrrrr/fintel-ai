import Link from "next/link";
import { Search } from "@/components/search";
import { LineChart, Sparkline } from "@/components/charts";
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
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="fade-in">
            <span className="eyebrow">NIFTY 50 · data as of {dateLabel(m.asOf)}</span>
            <h1>Research every NIFTY 50 stock the way a <em>quant desk</em> would.</h1>
            <p className="lede">
              Fintel ranks the index on five factors, values each company with three independent models, and simulates
              a year of prices to show the range of outcomes. Every number links back to its inputs.
            </p>
            <Search items={items} />
            <div className="hero-chips">
              {["RELIANCE", "TCS", "HDFCBANK", "INFY", "ITC"].map((sym) => (
                <Link key={sym} href={`/stock/${sym}`}>{sym}</Link>
              ))}
            </div>
          </div>
          <div className="card-stack fade-in" style={{ animationDelay: ".1s" }}>
            <div className="sec-head" style={{ marginBottom: 4 }}>
              <span className="eyebrow">Top ranked today</span>
              <Link href="/screener" className="btn ghost sm">Full screener →</Link>
            </div>
            {top.map((r) => (
              <Link key={r.symbol} href={`/stock/${encodeURIComponent(r.symbol)}`} className="mini">
                <span className="rank">#{r.rank}</span>
                <span>
                  <div className="name">{r.company}</div>
                  <div className="meta">{r.sector} · <span className={`num ${tone(r.changePct)}`}>{pct(r.changePct, 2, true)}</span> today</div>
                </span>
                <span className="right">
                  <Sparkline values={r.spark} />
                  <span className="num" style={{ fontSize: 20, minWidth: 30, textAlign: "right" }}>{r.composite}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="wrap">
        <div className="strip">
          <div className="stat"><span className="label">NIFTY 50</span><span className="value">{m.level.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</span><span className={`sub num ${tone(m.changePct)}`}>{pct(m.changePct, 2, true)} today</span></div>
          <div className="stat"><span className="label">One-year return</span><span className={`value ${tone(m.y1)}`}>{pct(m.y1, 1, true)}</span><span className="sub">price index</span></div>
          <div className="stat"><span className="label">Breadth</span><span className="value">{m.advancers}<span className="faint"> / {m.advancers + m.decliners}</span></span><span className="sub">constituents up on the day</span></div>
          <div className="stat"><span className="label">Median P/E</span><span className="value">{m.marketPE.toFixed(1)}x</span><span className="sub">forward where available</span></div>
        </div>
      </section>

      <section className="wrap" style={{ paddingTop: 40 }}>
        <div className="feature">
          <div>
            <span className="eyebrow">01 · Rank</span>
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
            <span className="eyebrow">02 · Value</span>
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
            <span className="eyebrow">03 · Stress</span>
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
            <span className="eyebrow">04 · Test</span>
            <h3>A backtest that admits its limits</h3>
            <p className="muted" style={{ marginTop: 12, fontSize: 14 }}>
              Strategy CAGR <b className="num accent">{pct(s.strategy.cagr)}</b> vs NIFTY <b className="num">{pct(s.index.cagr)}</b>, Sharpe {s.strategy.sharpe.toFixed(2)} vs {s.index.sharpe.toFixed(2)}.
            </p>
            <Link href="/backtest" className="btn sm" style={{ marginTop: 14 }}>Open the backtest →</Link>
          </div>
          <div className="panel pad">
            <LineChart
              dates={bt.curve.map((c) => c.date)}
              height={240}
              area={false}
              fmt="multiple"
              series={[
                { name: "Momentum top 10", color: "var(--accent)", values: bt.curve.map((c) => c.strategy), width: 2.2 },
                { name: "Equal weight", color: "var(--muted)", values: bt.curve.map((c) => c.equal), dash: "4 4" },
                { name: "NIFTY 50", color: "var(--blue)", values: bt.curve.map((c) => c.index) },
              ]}
            />
          </div>
        </div>
      </section>
    </>
  );
}

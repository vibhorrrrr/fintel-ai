import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { FanChart, Histogram, PriceChart, ScoreRing } from "@/components/charts";
import { LivePrice } from "@/components/live";
import { Ask } from "@/components/chat";
import { WatchButton } from "@/components/watch";
import { getReport, universe } from "@/lib/research";
import { FACTOR_LABELS, WEIGHTS } from "@/lib/quant/factors";
import { FACTORS } from "@/lib/types";
import { crore, dateLabel, heat, metric, pct, price, rupees, tone } from "@/lib/format";

export const dynamicParams = false;

export function generateStaticParams() {
  return universe.map((s) => ({ symbol: s.symbol }));
}

type Props = { params: Promise<{ symbol: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = getReport(decodeURIComponent((await params).symbol));
  if (!r) return {};
  return {
    title: `${r.company} (${r.symbol}) research`,
    description: `${r.company}: Fintel score ${r.factors.composite}/100, rank #${r.factors.rank} in the NIFTY 50. ${r.thesis.valuation}`,
  };
}

export default async function StockPage({ params }: Props) {
  const r = getReport(decodeURIComponent((await params).symbol));
  if (!r) notFound();
  const f = r.fundamentals;
  const v = r.valuation;
  const s = r.simulation;
  const maxModel = Math.max(r.price, ...v.models.map((m) => m.value ?? 0)) * 1.08;
  const corporateAction = r.symbol === "TMPV";

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/screener">Screener</Link><span>/</span><span>{r.sector}</span><span>/</span><span className="accent">{r.symbol}</span>
      </nav>

      <header className="stock-head fade-in">
        <div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span className="chip mono">NSE: {r.symbol}</span>
            <span className="chip">{r.sector}</span>
            {r.industry && <span className="chip">{r.industry}</span>}
            <WatchButton symbol={r.symbol} />
          </div>
          <h1>{r.company}</h1>
          <span className="muted" style={{ fontSize: 14 }}>
            Market cap {crore(r.marketCap)} · 52-week range {price(r.low52)} – {price(r.high52)}
          </span>
        </div>
        <LivePrice symbol={r.symbol} price={r.price} previousClose={r.previousClose} fair={v.fairValue} />
      </header>

      <div className="layout">
        <div className="sections">
          <section className="panel pad verdict fade-in" aria-label="Verdict">
            <ScoreRing score={r.factors.composite} />
            <div>
              <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 10, flexWrap: "wrap" }}>
                <span className={`stance ${r.stance}`}>{r.stance}</span>
                <span className="chip">Rank #{r.factors.rank} of 50</span>
                <span className="chip">#{r.factors.sectorRank} of {r.factors.sectorSize} in sector</span>
                <span className="chip">Data confidence {r.confidence}%</span>
              </div>
              <p style={{ margin: "0 0 10px", fontSize: 17, letterSpacing: "-0.01em", textWrap: "pretty" }}>{r.thesis.headline}</p>
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>{r.thesis.valuation}</p>
              {corporateAction && (
                <p style={{ margin: "10px 0 0", fontSize: 13, color: "var(--accent)" }}>
                  Recent demerger: price history before the split and some fundamentals may describe the pre-demerger company.
                </p>
              )}
            </div>
          </section>

          <section className="panel pad">
            <PriceChart dates={r.chart.dates} stock={r.chart.stock} index={r.chart.index} symbol={r.symbol} />
            <div className="grid" style={{ gridTemplateColumns: "repeat(5, minmax(0,1fr))", marginTop: 16 }}>
              {([["1M", r.returns.m1], ["3M", r.returns.m3], ["6M", r.returns.m6], ["1Y", r.returns.y1], ["3Y", r.returns.y3]] as const).map(([k, x]) => (
                <div key={k} className="stat"><span className="label">{k}</span><span className={`value ${tone(x)}`} style={{ fontSize: 16 }}>{pct(x, 1, true)}</span></div>
              ))}
            </div>
          </section>

          <section className="grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <div className="panel pad">
              <div className="eyebrow" style={{ marginBottom: 12 }}>What supports it</div>
              <ul className="list good">{r.thesis.strengths.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
            <div className="panel pad">
              <div className="eyebrow" style={{ marginBottom: 12 }}>What holds it back</div>
              <ul className="list bad">{r.thesis.risks.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          </section>

          <section className="panel pad" id="factors">
            <div className="sec-head">
              <div>
                <h2 className="h-sec">Factor profile</h2>
                <p>Percentile against the other 49 NIFTY 50 stocks. 50 is the median; missing inputs count as 50.</p>
              </div>
            </div>
            {FACTORS.map((k) => (
              <div key={k} className="factor-row">
                <span style={{ fontSize: 14 }}>{FACTOR_LABELS[k]} <span className="faint mono" style={{ fontSize: 11 }}>{Math.round(WEIGHTS[k] * 100)}%</span></span>
                <div className="bar"><i style={{ width: `${r.factors.scores[k]}%`, background: r.factors.scores[k] >= 60 ? "var(--up)" : r.factors.scores[k] <= 40 ? "var(--down)" : "var(--accent)" }} /></div>
                <span className="num" style={{ textAlign: "right" }}>{r.factors.scores[k]}</span>
              </div>
            ))}
            <hr className="divider" />
            <table className="data">
              <thead><tr><th>Metric</th><th>Factor</th><th className="r">Value</th><th className="r">Percentile</th></tr></thead>
              <tbody>
                {r.factors.metrics.map((m) => (
                  <tr key={m.key}>
                    <td>{m.label}</td>
                    <td className="muted">{FACTOR_LABELS[m.factor]}</td>
                    <td className="r num">{metric(m.value, m.format)}</td>
                    <td className="r"><span className="pctile" style={heat(m.pct)}>{m.pct ?? "—"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="panel pad" id="valuation">
            <div className="sec-head">
              <div>
                <h2 className="h-sec">Valuation</h2>
                <p>Weighted blend: consensus 50%, sector multiple 25%, earnings model 25%. Models that cannot run are dropped and the rest re-weighted.</p>
              </div>
              <div className="stat" style={{ textAlign: "right" }}>
                <span className="label">Fair value</span>
                <span className="value">{rupees(v.fairValue)}</span>
                <span className={`sub num ${tone(v.upside)}`}>{pct(v.upside, 1, true)}</span>
              </div>
            </div>
            {v.models.map((m) => (
              <div key={m.key} className="model-row">
                <div><div style={{ fontWeight: 500 }}>{m.label}</div><div className="muted" style={{ fontSize: 12.5 }}>{m.note}</div></div>
                <div className="bar" style={{ height: 10 }}>
                  {m.value && <i style={{ width: `${(m.value / maxModel) * 100}%`, background: m.value >= r.price ? "var(--up)" : "var(--down)", opacity: 0.75 }} />}
                  <span style={{ position: "absolute", left: `${(r.price / maxModel) * 100}%`, top: -3, bottom: -3, width: 2, background: "var(--ink)" }} title="Current price" />
                </div>
                <div className="num" style={{ textAlign: "right" }}>{rupees(m.value)}</div>
              </div>
            ))}
            <div className="grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", marginTop: 18 }}>
              <div className="stat"><span className="label">Cost of equity</span><span className="value" style={{ fontSize: 17 }}>{pct(v.costOfEquity)}</span><span className="sub">6.8% risk-free + β × 5.5%</span></div>
              <div className="stat"><span className="label">Growth estimate</span><span className="value" style={{ fontSize: 17 }}>{pct(v.growth)}</span><span className="sub">median of EPS and income trends</span></div>
              <div className="stat"><span className="label">Growth priced in</span><span className={`value ${v.impliedGrowth != null && v.impliedGrowth > v.growth ? "down" : "up"}`} style={{ fontSize: 17 }}>{pct(v.impliedGrowth)}</span><span className="sub">reverse DCF, ten-year fade</span></div>
            </div>
          </section>

          <section className="panel pad" id="scenarios">
            <div className="sec-head">
              <div>
                <h2 className="h-sec">One-year scenarios</h2>
                <p>{r.thesis.risk} Drift is the {pct(s.drift)} cost of equity, so the median assumes no edge.</p>
              </div>
            </div>
            <FanChart fan={s.fan} price={r.price} fair={v.fairValue} />
            <div className="scen" style={{ marginTop: 16 }}>
              {s.scenarios.map((x) => (
                <div key={x.name}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                    <span className="eyebrow" style={{ color: x.name === "Bull" ? "var(--up)" : x.name === "Bear" ? "var(--down)" : undefined }}>{x.name}</span>
                    <span className="p">{Math.round(x.probability * 100)}%</span>
                  </div>
                  <div className="muted" style={{ fontSize: 12.5, margin: "4px 0 10px" }}>{x.rule}</div>
                  <div className="num">{Number.isFinite(x.value) ? rupees(x.value) : "—"} <span className={tone(x.change)}>{Number.isFinite(x.change) ? pct(x.change, 0, true) : ""}</span></div>
                  <div className="faint" style={{ fontSize: 11.5 }}>median path in band</div>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 18 }}>
              <div className="eyebrow" style={{ marginBottom: 8 }}>Distribution of one-year returns</div>
              <Histogram bins={s.histogram} />
            </div>
          </section>

          <section className="panel pad" id="risk">
            <h2 className="h-sec" style={{ marginBottom: 14 }}>Risk</h2>
            <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
              <div className="stat"><span className="label">Volatility (1y)</span><span className="value">{pct(r.risk.vol1y, 0)}</span><span className="sub">{r.risk.level} risk</span></div>
              <div className="stat"><span className="label">Beta to NIFTY</span><span className="value">{r.risk.beta?.toFixed(2) ?? "—"}</span><span className="sub">two-year daily</span></div>
              <div className="stat"><span className="label">Max drawdown (3y)</span><span className="value down">{pct(r.risk.maxDrawdown3y, 0)}</span><span className="sub">now {pct(r.risk.currentDrawdown, 0)} from peak</span></div>
              <div className="stat"><span className="label">1-day VaR (95%)</span><span className="value">{pct(r.risk.var95, 1)}</span><span className="sub">historical, last year</span></div>
              <div className="stat"><span className="label">P(lose &gt; 20%)</span><span className="value">{pct(s.probLoss20, 0)}</span><span className="sub">over one year</span></div>
              <div className="stat"><span className="label">P(reach fair value)</span><span className="value">{pct(s.probAboveFair, 0)}</span><span className="sub">by year end</span></div>
            </div>
          </section>

          {f && (
            <section className="panel pad" id="fundamentals">
              <h2 className="h-sec" style={{ marginBottom: 14 }}>Fundamentals</h2>
              <table className="data">
                <tbody>
                  {([
                    ["P/E (trailing / forward)", `${f.trailingPE?.toFixed(1) ?? "—"} / ${f.forwardPE?.toFixed(1) ?? "—"}`],
                    ["Price / book", f.priceToBook?.toFixed(2) ?? "—"],
                    ["EPS (trailing / forward)", `${price(f.trailingEps)} / ${price(f.forwardEps)}`],
                    ["Return on equity", pct(f.roe)],
                    ["Operating / net margin", `${pct(f.operatingMargin)} / ${pct(f.profitMargin)}`],
                    ["Revenue / earnings growth (YoY)", `${pct(f.revenueGrowth)} / ${pct(f.earningsGrowth)}`],
                    ["Debt / equity", f.debtToEquity != null ? `${(f.debtToEquity / 100).toFixed(2)}x` : "—"],
                    ["Dividend yield", pct(f.dividendYield, 2)],
                    ["Analyst targets (low / mean / high)", `${rupees(f.targetLow)} / ${rupees(f.targetMean)} / ${rupees(f.targetHigh)}`],
                    ["Analysts covering", f.analysts ?? "—"],
                  ] as const).map(([k, val]) => (
                    <tr key={k}><td className="muted">{k}</td><td className="r num">{val}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {r.about && (
            <section className="panel pad">
              <h2 className="h-sec" style={{ marginBottom: 10 }}>About</h2>
              <div className="prose"><p>{r.about}</p></div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
                {r.website && <a className="chip" href={r.website} target="_blank" rel="noreferrer">Company site ↗</a>}
                <a className="chip" href={`https://www.nseindia.com/get-quotes/equity?symbol=${encodeURIComponent(r.symbol)}`} target="_blank" rel="noreferrer">NSE quote ↗</a>
                <a className="chip" href="https://www.nseindia.com/companies-listing/corporate-filings-announcements" target="_blank" rel="noreferrer">NSE filings ↗</a>
              </div>
            </section>
          )}
        </div>

        <aside className="sticky">
          <Ask symbol={r.symbol} company={r.company} />
          {r.peers.length > 0 && (
            <div className="panel pad">
              <div className="eyebrow" style={{ marginBottom: 10 }}>Sector peers</div>
              <table className="data">
                <thead><tr><th>Stock</th><th className="r">Score</th><th className="r">Upside</th><th className="r">1Y</th></tr></thead>
                <tbody>
                  {r.peers.slice(0, 7).map((p) => (
                    <tr key={p.symbol}>
                      <td><Link href={`/stock/${encodeURIComponent(p.symbol)}`} className="mono" style={{ fontSize: 13 }}>{p.symbol}</Link></td>
                      <td className="r num">{p.composite}</td>
                      <td className={`r num ${tone(p.upside)}`}>{pct(p.upside, 0, true)}</td>
                      <td className={`r num ${tone(p.y1)}`}>{pct(p.y1, 0, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="faint" style={{ fontSize: 12, margin: 0 }}>
            Prices and fundamentals: Yahoo Finance, snapshot of {dateLabel(r.asOf)}. Not investment advice.
          </p>
        </aside>
      </div>
    </div>
  );
}

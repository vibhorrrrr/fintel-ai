# Fintel

**Quant research for the NIFTY 50.** Every constituent gets a factor score, three fair-value models, a one-year Monte Carlo risk range and a plain-English thesis, all built from real NSE market data. A walk-forward backtest checks whether the price factors actually work.

**Live:** https://fintel-vibhor.vercel.app · [Methodology](https://fintel-vibhor.vercel.app/methodology) · [Backtest](https://fintel-vibhor.vercel.app/backtest)

![Landing page](docs/home.webp)

## What it does

| | |
|---|---|
| **Rank** | Fifteen metrics across value, quality, growth, momentum and low risk, each converted to a percentile within the index. Valuation metrics are also ranked inside the sector, so banks are not compared to software companies on P/E. Missing data scores a neutral 50. |
| **Value** | A sector multiple, a ten-year earnings model using the reinvestment identity *payout = 1 − g/ROE*, and analyst consensus, blended into a fair value. A **reverse DCF** solves for the growth rate today's price already assumes. |
| **Stress** | 2,000 one-year paths from a stationary block bootstrap of the stock's own daily returns, re-centred on the CAPM cost of equity. Bull, base and bear probabilities are measured shares of paths, not opinions. |
| **Test** | Monthly walk-forward backtest of risk-adjusted 12-1 momentum with trading costs, information coefficient, t-statistic and an explicit list of its biases. |
| **Ask** | Q&A grounded in the report's numbers. Uses Claude when `ANTHROPIC_API_KEY` is set, a deterministic rule engine otherwise. |

![Stock report](docs/stock.webp)

## How it is built

```
scripts/snapshot.mjs      Yahoo Finance → data/snapshot.json (5y daily closes + fundamentals)
lib/quant/stats.ts        returns, volatility, drawdown, beta, ranks, seeded RNG
lib/quant/factors.ts      cross-sectional factor model
lib/quant/valuation.ts    fair-value ensemble and reverse DCF
lib/quant/montecarlo.ts   block-bootstrap simulation
lib/quant/backtest.ts     walk-forward factor backtest
lib/research.ts           assembles reports, screener rows and market summary
app/                      Next.js 16 App Router: static report pages, screener, backtest, APIs
```

- **Data pipeline.** A GitHub Action runs every weekday after the NSE close, refreshes the snapshot and commits it; the host redeploys on the push. All 50 report pages are pre-rendered at build time, and a `/api/quote` endpoint layers a live (delayed) price on top.
- **Deterministic.** The same snapshot always produces the same report: simulations are seeded per ticker and there are no hand-entered scores.
- **No chart library.** Charts are hand-written SVG with hover tooltips, so the client bundle stays small.
- **Ridgeline hero.** The landing page draws a ridgeline of simulated one-year outcomes: 2,000 seeded GARCH(1,1) paths with Student-t shocks, smoothed into a density per month and rescaled to any stock's volatility without re-simulating (`lib/ridgeline/model.ts`). It is server-rendered, so it shows without JavaScript.
- **Light and dark themes.** The theme follows the time of day by default; a manual choice holds until the next day/night change.
- **Tested.** `vitest` covers the statistics, valuation inversion, simulation reproducibility and backtest invariants. CI runs type-check, tests and a production build.

| Screener | Backtest |
|---|---|
| ![Screener](docs/screener.webp) | ![Backtest](docs/backtest.webp) |

## Run it locally

```bash
npm install
npm run dev            # http://localhost:3000
npm test               # quant engine tests
npm run snapshot       # refresh data/snapshot.json from Yahoo Finance
```

Optional: set `ANTHROPIC_API_KEY` to answer report questions with Claude (`CLAUDE_MODEL` overrides the default `claude-opus-5-5`).

## Deploy

The live site runs on **Vercel** (framework preset Next.js, functions in Mumbai, `bom1`): import the repository and deploy; no configuration file is needed. `ANTHROPIC_API_KEY` is optional.

`render.yaml` still defines a free Node web service as an alternative. On Render choose **New → Blueprint**, pick this repository, and it builds with `npm ci && npm run build` and starts with `npm start`.

## Honest limits

- Fundamentals are vendor aggregates from Yahoo Finance, not audited filings.
- EPS-based models misprice insurers, holding companies and loss-makers; the ensemble drops models that cannot run.
- The backtest uses today's index membership (survivorship bias) and tests price factors only, because there is no point-in-time fundamentals history.
- Educational research, not investment advice. Fintel is not a SEBI-registered adviser or research analyst.

## License

Proprietary. All rights reserved.

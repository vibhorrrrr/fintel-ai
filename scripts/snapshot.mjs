// Builds data/snapshot.json: five years of daily closes plus a fundamentals
// block for every NIFTY 50 constituent and the index itself.
//
//   node scripts/snapshot.mjs            # full refresh
//   node scripts/snapshot.mjs TCS INFY   # refresh only these, keep the rest
//
// Yahoo Finance is the source. Fundamentals need a session cookie and crumb,
// which the script obtains the same way a browser would. Any symbol that
// fails keeps its previous entry so a flaky run never shrinks the dataset.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "data", "snapshot.json");
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const INDEX = "^NSEI";

const universeSrc = await readFile(join(ROOT, "lib", "universe.ts"), "utf8");
const UNIVERSE = [...universeSrc.matchAll(/symbol: "([^"]+)"/g)].map((m) => m[1]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const yahoo = (s) => (s.startsWith("^") ? s : `${s}.NS`);

let cookie = "";
let crumb = "";

async function get(url, { json = true, tries = 4 } = {}) {
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, Cookie: cookie } });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) return null;
      return json ? await res.json() : res;
    } catch (err) {
      if (attempt === tries) {
        console.warn(`  gave up on ${url.slice(0, 90)}: ${err.message}`);
        return null;
      }
      await sleep(800 * 2 ** attempt);
    }
  }
  return null;
}

async function session() {
  const res = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual" });
  cookie = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  const r = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { "User-Agent": UA, Cookie: cookie } });
  crumb = r.ok ? (await r.text()).trim() : "";
  console.log(crumb ? "session ok" : "no crumb: fundamentals will be skipped");
}

async function history(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahoo(symbol))}?range=5y&interval=1d&events=div%2Csplit`;
  const json = await get(url);
  const r = json?.chart?.result?.[0];
  if (!r?.timestamp) return null;
  const adj = r.indicators?.adjclose?.[0]?.adjclose ?? r.indicators?.quote?.[0]?.close;
  const vol = r.indicators?.quote?.[0]?.volume ?? [];
  const rows = [];
  r.timestamp.forEach((t, i) => {
    const c = adj?.[i];
    if (c == null || !Number.isFinite(c)) return;
    const d = new Date((t + (r.meta?.gmtoffset ?? 19800)) * 1000).toISOString().slice(0, 10);
    rows.push([d, Math.round(c * 100) / 100, vol[i] ?? 0]);
  });
  return {
    rows,
    price: r.meta?.regularMarketPrice ?? rows.at(-1)?.[1],
    previousClose: rows.length > 1 ? rows[rows.length - 2][1] : null,
    high52: r.meta?.fiftyTwoWeekHigh ?? null,
    low52: r.meta?.fiftyTwoWeekLow ?? null,
  };
}

const raw = (v) => (v && typeof v === "object" ? (v.raw ?? null) : (v ?? null));

async function fundamentals(symbol) {
  if (!crumb) return null;
  const modules = "price,summaryDetail,defaultKeyStatistics,financialData,assetProfile";
  const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(yahoo(symbol))}?modules=${modules}&crumb=${encodeURIComponent(crumb)}`;
  const r = (await get(url))?.quoteSummary?.result?.[0];
  if (!r) return null;
  const sd = r.summaryDetail ?? {}, ks = r.defaultKeyStatistics ?? {}, fd = r.financialData ?? {}, ap = r.assetProfile ?? {}, pr = r.price ?? {};
  const summary = String(ap.longBusinessSummary ?? "").replace(/\s+/g, " ").trim();
  return {
    marketCap: raw(pr.marketCap) ?? raw(sd.marketCap),
    trailingPE: raw(sd.trailingPE),
    forwardPE: raw(sd.forwardPE) ?? raw(ks.forwardPE),
    priceToBook: raw(ks.priceToBook),
    trailingEps: raw(ks.trailingEps),
    forwardEps: raw(ks.forwardEps),
    bookValue: raw(ks.bookValue),
    roe: raw(fd.returnOnEquity),
    roa: raw(fd.returnOnAssets),
    profitMargin: raw(fd.profitMargins),
    operatingMargin: raw(fd.operatingMargins),
    revenueGrowth: raw(fd.revenueGrowth),
    earningsGrowth: raw(fd.earningsGrowth),
    debtToEquity: raw(fd.debtToEquity),
    currentRatio: raw(fd.currentRatio),
    freeCashflow: raw(fd.freeCashflow),
    totalRevenue: raw(fd.totalRevenue),
    dividendYield: raw(sd.dividendYield),
    payoutRatio: raw(sd.payoutRatio),
    beta: raw(sd.beta),
    targetMean: raw(fd.targetMeanPrice),
    targetHigh: raw(fd.targetHighPrice),
    targetLow: raw(fd.targetLowPrice),
    analysts: raw(fd.numberOfAnalystOpinions),
    recommendation: raw(fd.recommendationMean),
    industry: ap.industry ?? null,
    website: ap.website ?? null,
    employees: ap.fullTimeEmployees ?? null,
    about: summary.length > 700 ? summary.slice(0, summary.lastIndexOf(". ", 700) + 1) || summary.slice(0, 700) : summary,
  };
}

async function annuals(symbol) {
  const types = ["annualTotalRevenue", "annualNetIncome", "annualDilutedEPS", "annualFreeCashFlow"];
  const now = Math.floor(Date.now() / 1000);
  const url = `https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(yahoo(symbol))}?type=${types.join(",")}&period1=1420070400&period2=${now}`;
  const res = (await get(url))?.timeseries?.result ?? [];
  const out = {};
  for (const series of res) {
    const type = series?.meta?.type?.[0];
    if (!type || !series[type]) continue;
    const key = type.replace("annual", "").replace(/^./, (c) => c.toLowerCase());
    out[key] = series[type]
      .filter(Boolean)
      .map((p) => [p.asOfDate.slice(0, 4), raw(p.reportedValue)])
      .filter(([, v]) => v != null);
  }
  return out;
}

async function main() {
  const only = process.argv.slice(2);
  let previous = { stocks: {} };
  try { previous = JSON.parse(await readFile(OUT, "utf8")); } catch { /* first run */ }

  await session();
  const targets = only.length ? only : [INDEX, ...UNIVERSE];
  const stocks = { ...previous.stocks };
  // Old snapshot stores compact series; rebuild rows so re-alignment works.
  let index = previous.index && previous.dates ? { ...previous.index, rows: previous.dates.map((d, i) => [d, previous.index.closes[i], 0]) } : null;
  for (const [key, s] of Object.entries(stocks)) {
    if (s.closes && previous.dates) {
      const { closes, ...rest } = s;
      stocks[key] = { ...rest, rows: previous.dates.map((d, i) => [d, closes[i], 0]).filter((r) => r[1] != null) };
    }
  }
  let ok = 0;

  for (const symbol of targets) {
    process.stdout.write(`${symbol.padEnd(12)}`);
    const h = await history(symbol);
    if (!h || h.rows.length < 60) { console.log("no history, kept previous"); continue; }
    if (symbol === INDEX) {
      index = { symbol, ...h };
      console.log(`${h.rows.length} days`);
      ok++;
      continue;
    }
    const f = await fundamentals(symbol);
    const a = await annuals(symbol);
    stocks[symbol] = { ...h, fundamentals: f ?? previous.stocks?.[symbol]?.fundamentals ?? null, annual: Object.keys(a).length ? a : previous.stocks?.[symbol]?.annual ?? {} };
    console.log(`${h.rows.length} days${f ? ", fundamentals" : ""}${Object.keys(a).length ? ", annuals" : ""}`);
    ok++;
    await sleep(350);
  }

  for (const key of Object.keys(stocks)) if (!UNIVERSE.includes(key)) delete stocks[key];
  if (!index) throw new Error("index history missing");

  // Align every series to the index's trading calendar so the app can treat
  // prices as a matrix. Missing days are forward-filled; days before listing
  // are null.
  const dates = index.rows.map((r) => r[0]);
  const align = (rows) => {
    const byDate = new Map(rows.map((r) => [r[0], r[1]]));
    let last = null;
    return dates.map((d) => (byDate.has(d) ? (last = byDate.get(d)) : last));
  };
  const compact = (h) => {
    const { rows, ...rest } = h;
    if (!rows) return h; // already compact from a previous snapshot
    const vols = rows.slice(-63).map((r) => r[2]).filter((v) => v > 0);
    return { ...rest, closes: align(rows), avgVolume: vols.length ? Math.round(vols.reduce((a, b) => a + b, 0) / vols.length) : rest.avgVolume ?? null };
  };
  for (const key of Object.keys(stocks)) {
    const s = stocks[key];
    stocks[key] = s.rows ? compact(s) : s;
  }

  await mkdir(dirname(OUT), { recursive: true });
  const { rows: _rows, ...indexMeta } = index;
  const snapshot = {
    generatedAt: new Date().toISOString(),
    source: "Yahoo Finance",
    dates,
    index: { ...indexMeta, closes: index.rows.map((r) => r[1]) },
    stocks,
  };
  await writeFile(OUT, JSON.stringify(snapshot));
  console.log(`\nwrote ${Object.keys(stocks).length} stocks (${ok} refreshed) to data/snapshot.json`);
}

main().catch((err) => { console.error(err); process.exit(1); });

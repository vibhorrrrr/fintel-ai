import { NextRequest, NextResponse } from "next/server";
import { universe } from "@/lib/universe";

const cache = new Map<string, { at: number; body: { price: number; previousClose: number; time: number } }>();
const TTL = 60_000;

export async function GET(req: NextRequest) {
  const symbol = req.nextUrl.searchParams.get("symbol") ?? "";
  if (!universe.some((s) => s.symbol === symbol)) return NextResponse.json({ error: "Unknown symbol" }, { status: 404 });

  const hit = cache.get(symbol);
  if (hit && Date.now() - hit.at < TTL) return NextResponse.json(hit.body);

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}.NS?interval=5m&range=1d`;
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; Fintel/1.0)" }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error(String(res.status));
    const meta = (await res.json())?.chart?.result?.[0]?.meta;
    const price = Number(meta?.regularMarketPrice);
    const previousClose = Number(meta?.chartPreviousClose ?? meta?.previousClose);
    if (!price || !previousClose) throw new Error("empty quote");
    const body = { price, previousClose, time: Number(meta?.regularMarketTime) * 1000 };
    cache.set(symbol, { at: Date.now(), body });
    return NextResponse.json(body, { headers: { "Cache-Control": "public, max-age=60" } });
  } catch {
    return NextResponse.json({ error: "Live quote unavailable" }, { status: 503 });
  }
}

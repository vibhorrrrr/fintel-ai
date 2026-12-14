import type { Metadata } from "next";
import { Screener } from "@/components/screener";
import { marketSummary, screen } from "@/lib/research";
import { dateLabel } from "@/lib/format";

export const metadata: Metadata = { title: "NIFTY 50 screener", description: "Every NIFTY 50 stock ranked on value, quality, growth, momentum and risk." };

export default function ScreenerPage() {
  const rows = screen();
  const m = marketSummary();
  return (
    <div className="wrap" style={{ paddingTop: 40, paddingBottom: 60 }}>
      <div className="sec-head">
        <div>
          <span className="eyebrow">Screener, as of {dateLabel(m.asOf)}</span>
          <h1 className="h-sec" style={{ fontSize: 34, letterSpacing: "-0.035em", marginTop: 8 }}>The NIFTY 50, ranked</h1>
          <p>Factor columns are percentiles within the index: green is better than most peers, red worse. Click a header to sort; star a row to build a watchlist stored in this browser.</p>
        </div>
      </div>
      <Screener rows={rows} />
    </div>
  );
}

import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Footer, Nav } from "@/components/chrome";
import { marketSummary, universe } from "@/lib/research";

const sans = Geist({ subsets: ["latin"], variable: "--geist-sans" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--geist-mono" });

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b0d0c" };

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "https://fintel-ai.onrender.com"),
  title: { default: "Fintel · Quant research for the NIFTY 50", template: "%s · Fintel" },
  description:
    "Factor scores, fair-value models, Monte Carlo risk ranges and a walk-forward backtest for every NIFTY 50 stock, built from live NSE data.",
  openGraph: { type: "website", siteName: "Fintel" },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const m = marketSummary();
  const items = universe.map(({ symbol, company, sector, aliases }) => ({ symbol, company, sector, aliases }));
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <Nav items={items} nifty={{ level: m.level, changePct: m.changePct }} />
        <main id="main">{children}</main>
        <Footer generatedAt={m.generatedAt} />
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, Newsreader } from "next/font/google";
import "./globals.css";
import { Footer, Nav } from "@/components/chrome";
import { SmoothScroll } from "@/components/smooth-scroll";
import { marketSummary, universe } from "@/lib/research";

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  display: "swap",
  preload: true,
});

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-sans",
  display: "swap",
  preload: true,
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "https://fintel-vibhor.vercel.app"),
  title: { default: "Fintel — Quant research for the NIFTY 50", template: "%s — Fintel" },
  description:
    "Factor scores, fair-value models, Monte Carlo risk ranges and a walk-forward backtest for every NIFTY 50 stock, built from live NSE data.",
  openGraph: { type: "website", siteName: "Fintel" },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/icon.svg" },
};

const BOOT_SCRIPT = `(() => {
  try {
    var hour = new Date().getHours();
    var period = hour >= 6 && hour < 17 ? "day" : "night";
    var byTime = period === "day" ? "light" : "dark";
    var raw = localStorage.getItem("fintel-theme-v2");
    var parsed = raw ? JSON.parse(raw) : null;
    var theme = parsed && parsed.period === period && (parsed.theme === "light" || parsed.theme === "dark")
      ? parsed.theme
      : byTime;
    var root = document.documentElement;
    root.setAttribute("data-theme", theme);
    root.style.colorScheme = theme;
    var color = theme === "light" ? "#EEF2F1" : "#0D1A1F";
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) metas[i].setAttribute("content", color);
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced && !sessionStorage.getItem("fintel-preloaded")) {
      root.classList.add("js-preload");
    }
  } catch (e) {}
})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const m = marketSummary();
  const items = universe.map(({ symbol, company, sector, aliases }) => ({ symbol, company, sector, aliases }));
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning className={`${newsreader.variable} ${plexSans.variable}`}>
      <head>
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0D1A1F" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content="#EEF2F1" />
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body>
        <SmoothScroll />
        <Nav items={items} nifty={{ level: m.level, changePct: m.changePct }} />
        <main id="main">{children}</main>
        <Footer generatedAt={m.generatedAt} />
      </body>
    </html>
  );
}

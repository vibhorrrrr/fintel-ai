# Design notes — Ridgeline of Outcomes Hero, Preloader, Nav & Dual Theme

## What we tried
- **Basalt & Paper token system**: Replaced all hardcoded dark-terminal colors and `Geist` / `Geist Mono` with `Newsreader` (optical-size display) and `IBM Plex Sans` (UI, body, and `tabular-nums lining-nums`). Nudged light-mode `--ridge-tail` from `#CFE0E2` (`1.30:1`) to `#C1D3D6` (`1.48:1`) against `--ridge-fill` (`#F8FAF9`) so every token passes contrast checks in both themes.
- **Ridgeline mathematical model**: Built a deterministic seeded (`mulberry32` on `asOf` date) 2,000-path × 252-step GARCH(1,1) + Student-t (df 4) simulation in standardised units (`lib/ridgeline/model.ts`), computing Silverman KDEs over 181 grid points for months 1–12. Projection to any stock/index is affine without re-simulation.
- **Inline SVG Ridgeline**: Server-rendered the final state at `720x560` so the visual works with JavaScript disabled, then synced to real pixel dimensions via `ResizeObserver`. Painter's order back-to-front with opaque `--ridge-fill` occlusion, `<clipPath>` tail shading, `--signal` median spine, and zero-re-render DOM-ref updates for target scrub, horizon focus, keyboard slider, and stock morph.
- **Sparkline cadence guard**: Discovered `screen()` samples `spark` every 3 trading days (~43 points) rather than daily closes, so `estimateSigmaFromSeries` silently falls back to the index distribution rather than mis-scaling 3-day volatility.

## What we cut and why
- **Removed `.panel` drop shadows**: Kept crisp `1px solid var(--rule)` hairlines everywhere so cards and containers read like a flat, precise research journal.
- **Removed duplicate index level, glow blob, card chrome, arrows, and monospace eyebrows**: Consolidated the NIFTY 50 level into the nav pill, replaced the six bordered hero cards with a single hairline-separated 6-column board (and mobile scroll-snap carousel), and removed all `→` arrows, dot-joined uppercase eyebrows, and `01 ·` markers.

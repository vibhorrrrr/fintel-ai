const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const inr0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export const price = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "—" : `₹${x >= 10000 ? inr0.format(x) : inr.format(x)}`);
export const rupees = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "—" : `₹${inr0.format(x)}`);
export const num = (x: number | null | undefined, d = 2) => (x == null || !Number.isFinite(x) ? "—" : x.toFixed(d));

export function pct(x: number | null | undefined, d = 1, signed = false) {
  if (x == null || !Number.isFinite(x)) return "—";
  const s = (x * 100).toFixed(d);
  return `${signed && x > 0 ? "+" : ""}${s}%`;
}

export const tone = (x: number | null | undefined) => (x == null ? "" : x > 0 ? "up" : x < 0 ? "down" : "");

/** Indian-style big numbers: lakh crore, crore. */
export function crore(x: number | null | undefined) {
  if (x == null || !Number.isFinite(x)) return "—";
  const cr = x / 1e7;
  if (cr >= 1e5) return `₹${(cr / 1e5).toFixed(2)} L Cr`;
  if (cr >= 1) return `₹${inr0.format(cr)} Cr`;
  return `₹${inr0.format(x)}`;
}

export function metric(value: number | null, format: "pct" | "x" | "num") {
  if (value == null) return "—";
  return format === "pct" ? pct(value) : format === "x" ? `${value.toFixed(2)}x` : value.toFixed(2);
}

/** Heat colour for a 0-100 percentile. */
export function heat(p: number | null | undefined) {
  if (p == null) return { background: "transparent", color: "var(--ink-3)" };
  const t = (p - 50) / 50;
  const pctMix = Math.round(Math.min(26, Math.abs(t) * 24 + 4));
  return t >= 0
    ? { background: `color-mix(in srgb, var(--gain) ${pctMix}%, transparent)`, color: p > 75 ? "var(--gain-ink)" : "var(--ink-2)" }
    : { background: `color-mix(in srgb, var(--loss) ${pctMix}%, transparent)`, color: p < 25 ? "var(--loss-ink)" : "var(--ink-2)" };
}

export const dateLabel = (iso: string) =>
  new Date(iso + (iso.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

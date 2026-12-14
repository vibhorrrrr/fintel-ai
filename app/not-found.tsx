import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap" style={{ padding: "120px 0", textAlign: "center" }}>
      <span className="eyebrow">404</span>
      <h1 style={{ fontSize: 40, letterSpacing: "-0.04em", margin: "12px 0" }}>No such page.</h1>
      <p className="muted">Fintel covers the fifty NIFTY 50 constituents. The screener lists them all.</p>
      <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 24 }}>
        <Link href="/screener" className="btn primary">Open the screener</Link>
        <Link href="/" className="btn">Home</Link>
      </div>
    </div>
  );
}

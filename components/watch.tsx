"use client";

import { useEffect, useState } from "react";

const KEY = "fintel.watchlist";

export function readWatchlist(): string[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; }
}

export function useWatchlist() {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    setList(readWatchlist());
    const sync = () => setList(readWatchlist());
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const toggle = (s: string) => {
    const next = list.includes(s) ? list.filter((x) => x !== s) : [...list, s];
    localStorage.setItem(KEY, JSON.stringify(next));
    setList(next);
  };
  return { list, toggle };
}

export function WatchButton({ symbol }: { symbol: string }) {
  const { list, toggle } = useWatchlist();
  const on = list.includes(symbol);
  return (
    <button className="chip" style={{ cursor: "pointer", background: "none", color: on ? "var(--accent)" : undefined, borderColor: on ? "var(--accent)" : undefined }} aria-pressed={on} onClick={() => toggle(symbol)}>
      {on ? "★ Watching" : "☆ Watch"}
    </button>
  );
}

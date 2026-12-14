"use client";

import { useRef, useState } from "react";

type Msg = { role: "user" | "bot"; text: string; engine?: string };

const SUGGESTIONS = ["Why this score?", "What is the bear case?", "Is it expensive?", "How risky is it?", "How does it compare to peers?"];

export function Ask({ symbol, company }: { symbol: string; company: string }) {
  const [log, setLog] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    const history = log.slice(-6);
    setLog((l) => [...l, { role: "user", text: question }]);
    setQ("");
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol, question, history }),
      });
      const data = await res.json();
      setLog((l) => [...l, { role: "bot", text: data.answer ?? data.error ?? "No answer.", engine: data.engine }]);
    } catch {
      setLog((l) => [...l, { role: "bot", text: "Could not reach the research service. Try again in a moment." }]);
    } finally {
      setBusy(false);
      setTimeout(() => end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 30);
    }
  };

  return (
    <div className="panel pad">
      <div className="eyebrow" style={{ marginBottom: 6 }}>Ask about {symbol}</div>
      <p className="muted" style={{ margin: "0 0 12px", fontSize: 13.5 }}>Answers use only this report&apos;s numbers for {company}.</p>
      {log.length === 0 && (
        <div className="suggest">
          {SUGGESTIONS.map((s) => <button key={s} onClick={() => ask(s)}>{s}</button>)}
        </div>
      )}
      {log.length > 0 && (
        <div className="chat-log" aria-live="polite">
          {log.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              {m.text}
              {m.engine && <span className="src">{m.engine === "claude" ? "Claude, grounded in this report" : "Rule-based, from this report"}</span>}
            </div>
          ))}
          {busy && <div className="msg bot"><span className="typing"><i /><i /><i /></span></div>}
          <div ref={end} />
        </div>
      )}
      <form className="chat-form" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask a question" aria-label="Question" maxLength={300} />
        <button className="btn primary sm" style={{ height: 40 }} disabled={busy}>Ask</button>
      </form>
    </div>
  );
}

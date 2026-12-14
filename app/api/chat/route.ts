import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { getReport } from "@/lib/research";
import { reportContext, ruleAnswer } from "@/lib/answer";

const SYSTEM = `You are Fintel's research assistant for Indian equities. Answer questions about one NIFTY 50 stock using only the JSON report provided. Rules:
- Use the report's numbers; never invent figures, news, or events that are not in it. If the report cannot answer, say so plainly.
- Write 2 to 5 short sentences of plain prose with no headings or markdown. Format money as ₹ and ratios as percentages.
- Explain what the numbers mean for an investor, but do not tell the user to buy or sell. This is educational research, not advice.
- Scores are percentiles within the NIFTY 50, not absolute quality grades. Scenario probabilities come from a block-bootstrap simulation with CAPM drift.`;

type Turn = { role: "user" | "bot"; text: string };

const client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const question = String(body?.question ?? "").slice(0, 300).trim();
  const report = getReport(String(body?.symbol ?? ""));
  if (!question || !report) return NextResponse.json({ error: "Ask a question about a NIFTY 50 stock." }, { status: 400 });

  if (client) {
    try {
      const history: Anthropic.Beta.BetaMessageParam[] = (Array.isArray(body?.history) ? (body.history as Turn[]) : [])
        .slice(-6)
        .map((t) => ({ role: t.role === "bot" ? "assistant" : "user", content: String(t.text).slice(0, 1500) }));
      while (history[0]?.role === "assistant") history.shift();

      const response = await client.beta.messages.create({
        model: process.env.CLAUDE_MODEL ?? "claude-opus-5-5",
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        system: [
          { type: "text", text: SYSTEM },
          { type: "text", text: `Report:\n${JSON.stringify(reportContext(report))}`, cache_control: { type: "ephemeral" } },
        ],
        messages: [...history, { role: "user", content: question }],
      } as Anthropic.Beta.MessageCreateParamsNonStreaming);

      if (response.stop_reason !== "refusal") {
        const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
        if (text) return NextResponse.json({ answer: text, engine: "claude" });
      }
    } catch (err) {
      if (err instanceof Anthropic.RateLimitError) console.warn("chat: rate limited, using rule engine");
      else if (err instanceof Anthropic.APIError) console.warn(`chat: API error ${err.status}, using rule engine`);
      else console.warn("chat: unexpected error, using rule engine");
    }
  }
  return NextResponse.json({ answer: ruleAnswer(report, question), engine: "rules" });
}

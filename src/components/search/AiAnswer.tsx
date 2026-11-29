"use client";
import { useState } from "react";
import { Sparkles } from "lucide-react";

type Answer = { ok: true; answer: string; sources: { n: number; title: string; url: string }[] } | { ok: false; error: string };

/** "Ask AI" above the results: on request only (it costs money), from the results she can already see. */
export function AiAnswer({ q }: { q: string }) {
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const [a, setA] = useState<Answer | null>(null);
  const ask = async () => {
    setState("loading");
    try {
      const r = await fetch("/api/search/answer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q }) });
      setA(await r.json());
    } catch { setA({ ok: false, error: "Could not reach the server." }); }
    setState("done");
  };
  if (state === "idle") return <button type="button" className="btn-soft btn-sm" onClick={ask} data-testid="ai-ask"><Sparkles className="h-4 w-4" aria-hidden="true" />Ask AI about these results</button>;
  if (state === "loading") return <div className="ai-answer text-sm" aria-busy="true"><span className="spinner mr-2" aria-hidden="true" />Reading the results…</div>;
  if (!a?.ok) return <div className="ai-answer text-sm" role="status">{a?.error ?? "No answer."}</div>;
  // Turn [1] into links to the cited result.
  const parts = a.answer.split(/(\[\d+\])/g);
  return (
    <div className="ai-answer" role="status" data-testid="ai-answer">
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-marian"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" />AI answer · check the sources</p>
      <p className="mt-1">
        {parts.map((p, i) => {
          const m = /^\[(\d+)\]$/.exec(p);
          const s = m && a.sources.find((x) => x.n === +m[1]);
          return s ? <a key={i} href={s.url} title={s.title} className="text-xs font-bold no-underline">[{s.n}]</a> : <span key={i}>{p}</span>;
        })}
      </p>
    </div>
  );
}

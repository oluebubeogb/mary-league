/**
 * Optional AI answer above search results. It sees ONLY results the signed-in viewer is allowed to see
 * (search() runs again server-side with her permissions), never the whole database, and it must cite them.
 */
import type { Viewer } from "@/lib/auth";
import { aiAvailable, outputText, runModel } from "@/lib/ai";
import { getSettings } from "@/lib/settings";
import { search, type Hit } from "@/lib/search";

export type AiAnswer = { ok: true; answer: string; sources: { n: number; title: string; url: string }[] } | { ok: false; error: string };

const plain = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

export async function aiEnabledFor(v: Viewer | null) {
  if (!v) return false;
  const s = await getSettings();
  return !!s.models.search && (await aiAvailable());
}

export async function answer(v: Viewer, q: string): Promise<AiAnswer> {
  if (!(await aiEnabledFor(v))) return { ok: false, error: "AI answers are not available right now." };
  const r = await search(v, q, { limit: 4 });
  const hits = (Object.values(r.hits).flat().filter(Boolean) as Hit[]).sort((a, b) => b.rank - a.rank).slice(0, 8);
  if (!hits.length) return { ok: false, error: "Nothing found to answer from." };
  const sources = hits.map((h, i) => ({ n: i + 1, title: h.title, url: h.url }));
  const context = hits.map((h, i) => `[${i + 1}] ${h.title}${h.meta ? ` (${h.meta})` : ""}: ${plain(h.snippet).slice(0, 400)}`).join("\n");
  const prompt = `You help members of the Mary League Girls, a Catholic association of girls and young women in Nigeria, find things on their website.
Answer the question in 2-4 short sentences using ONLY the numbered search results below. Cite results like [1] or [2].
If the results do not answer the question, say so briefly and suggest a better search. Do not invent facts, dates or names.
Bible quotations must be copied exactly from the results.

Question: ${r.used}

Search results:
${context}

Answer:`;
  const s = await getSettings();
  const out = await runModel("search_answer", s.models.search, { prompt, max_tokens: 300, temperature: 0.2 }, { inputRef: `search:${q.slice(0, 80)}`, requestedBy: v.id });
  if (!out.ok) return { ok: false, error: out.error ?? "AI answer failed." };
  const text = outputText(out.output).trim();
  if (!text) return { ok: false, error: "AI answer was empty." };
  return { ok: true, answer: text.slice(0, 1500), sources };
}

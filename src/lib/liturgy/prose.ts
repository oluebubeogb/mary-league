import type { Verse } from "@/lib/bible/server";

/** Join a run of verses into natural paragraphs (no verse numbers). */
export function proseParagraphs(parts: { verses: Verse[] }[]): string[] {
  const paras: string[] = [];
  for (const p of parts) {
    let buf: string[] = [];
    let lastCh: number | undefined;
    const flush = () => { if (buf.length) { paras.push(buf.join(" ").replace(/\s+/g, " ").trim()); buf = []; } };
    for (const v of p.verses) {
      if (lastCh !== undefined && v.chapter !== lastCh) flush();
      lastCh = v.chapter;
      const t = v.text.trim();
      if (!t) continue;
      buf.push(t);
      const joined = buf.join(" ");
      if (joined.length > 420 && /[.?!]["']?$/.test(t)) flush();
    }
    flush();
  }
  return paras;
}

/** One stanza per cited group; one line per verse (psalm / canticle). */
export function psalmStanzas(parts: { verses: Verse[] }[]): string[][] {
  return parts.map((p) => p.verses.map((v) => v.text.trim()).filter(Boolean)).filter((s) => s.length);
}

/** Shorten a verse so it can stand as a refrain. */
export function asRefrain(text: string): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= 150) return t;
  const sentence = t.split(/(?<=[.?!])\s+/)[0] ?? t;
  if (sentence.length <= 170) return sentence;
  const clause = t.split(/[;:]\s+/)[0] ?? sentence;
  return clause.length <= 180 ? clause : `${clause.slice(0, 170).replace(/\s+\S*$/, "")}…`;
}

/**
 * Bible references as printed in lectionaries and typed by people: "Isa 63:16b-17, 19b; 64:2-7",
 * "Ps 72:1-2, 7-8", "Baruch 3:9-15, 32-4:4", "Luke 22:14—23:56", "3 John 5-8", "Esther C:12, 14-16",
 * "John 3:16", "Genesis 1", "1 Kgs 19". Numbers are modern Catholic (NABRE) numbers, which is how our
 * Bible text is stored. Half-verses (16b) are kept as whole verses and marked partial.
 */
import { findBook, BOOK_BY_CODE, type BookDef } from "./books";

export interface Segment {
  book: string; c1: number; v1: number; c2: number; v2: number;
  /** Verses cited by part (a/b/c...), shown whole but marked. Keys "c:v". */
  partial: string[];
}
export interface ParsedRef { book: BookDef; segments: Segment[]; label: string }

const WHOLE = 999;

/** Greek Esther chapters A-F (NABRE) → the Douay/RSV-CE placement (10:4-16:24). */
const ESTHER_LETTERS: Record<string, [number, number, number, number][]> = {
  // [fromVerse, toVerse, chapter, firstVerse]
  A: [[1, 11, 11, 2], [12, 17, 12, 1]],
  B: [[1, 7, 13, 1]],
  C: [[1, 11, 13, 8], [12, 30, 14, 1]],
  D: [[1, 16, 15, 4]],
  E: [[1, 24, 16, 1]],
  F: [[1, 10, 10, 4], [11, 11, 11, 1]],
};
function estherLetter(letter: string, v: number): [number, number] | null {
  for (const [a, b, c, f] of ESTHER_LETTERS[letter] ?? []) if (v >= a && v <= b) return [c, f + (v - a)];
  return null;
}

const cleanCitation = (s: string) => s.replace(/^\s*cf\.?\s+/i, "").replace(/\b([A-Za-z]+) \1\b/g, "$1").replace(/\s+and\s+(?=\d)/g, ", ").replace(/(\d)([A-Ea-e]+)\b/g, (_m, d: string, l: string) => d + l.toLowerCase()).replace(/(\d)([a-e])(\d)/g, "$1$2-$3").replace(/\b(\d+)(?:-\d+){2,}-(\d+)\b/g, "$1-$2").replace(/[—–]/g, "-").replace(/\s*\.\s*$/, "").replace(/\s+/g, " ").replace(/\(\d+\)/g, "").trim();

/** Split off the book name: everything up to the first number that starts the chapter/verse part. */
function splitBook(s: string): [string, string] | null {
  const m = s.match(/^((?:[1-4]|[iI]{1,3}|[fF]irst|[sS]econd|[tT]hird)?\s*[A-Za-z][A-Za-z.\s]*?)\s*((?:[A-F](?=\s*:)|\d+(?=[:\s,.\-]|$))[\s\S]*)$/);
  if (!m) return null;
  return [m[1].trim(), m[2].trim()];
}

/** Parse "12:3-5, 7b; 13:1-2" for a known book. */
function parseNumbers(book: BookDef, rest: string, segs: Segment[]): boolean {
  const singleChapter = ["OBA", "PHM", "2JN", "3JN", "JUD"].includes(book.code);
  for (const part of rest.split(";").map((p) => p.trim()).filter(Boolean)) {
    let chapter: number | string | null = null;
    let body = part;
    const cm = part.match(/^([A-F]|\d+)\s*:\s*(.*)$/);
    if (cm) { chapter = /^\d+$/.test(cm[1]) ? +cm[1] : cm[1]; body = cm[2]; }
    else if (/^\d+$/.test(part) && !singleChapter) { segs.push({ book: book.code, c1: +part, v1: 1, c2: +part, v2: WHOLE, partial: [] }); continue; }
    else if (/^\d+\s*-\s*\d+$/.test(part) && !singleChapter) { const [a, b] = part.split("-").map((x) => +x.trim()); segs.push({ book: book.code, c1: a, v1: 1, c2: b, v2: WHOLE, partial: [] }); continue; }
    else if (singleChapter) chapter = 1;
    else if (segs.length && segs[segs.length - 1].book === book.code) chapter = segs[segs.length - 1].c2;
    else return false;
    let cur: number | string = chapter!;
    for (const item of body.split(",").map((x) => x.trim()).filter(Boolean)) {
      const r = item.match(/^(\d+)([a-z]*)(?:\s*-\s*(?:([A-F]|\d+)\s*:\s*)?(\d+)([a-z]*))?$/);
      if (!r) return false;
      const v1 = +r[1], p1 = r[2], c2raw = r[3], v2 = r[4] ? +r[4] : v1, p2 = r[4] ? r[5] : p1;
      const c2: number | string = c2raw ? (/^\d+$/.test(c2raw) ? +c2raw : c2raw) : cur;
      if (typeof cur === "string" || typeof c2 === "string") {
        // Esther A-F: map each verse separately (ranges stay inside one letter in practice)
        const letter = String(cur);
        for (let v = v1; v <= v2; v++) {
          const t = estherLetter(letter, v); if (!t) return false;
          const last = segs[segs.length - 1];
          if (last && last.book === book.code && last.c2 === t[0] && last.v2 === t[1] - 1) last.v2 = t[1];
          else segs.push({ book: book.code, c1: t[0], v1: t[1], c2: t[0], v2: t[1], partial: [] });
          if ((v === v1 && p1) || (v === v2 && p2)) segs[segs.length - 1].partial.push(`${t[0]}:${t[1]}`);
        }
        cur = c2; continue;
      }
      const seg: Segment = { book: book.code, c1: cur, v1, c2, v2, partial: [] };
      if (p1) seg.partial.push(`${cur}:${v1}`);
      if (p2 && (v2 !== v1 || c2 !== cur)) seg.partial.push(`${c2}:${v2}`);
      segs.push(seg);
      cur = c2;
    }
  }
  return segs.length > 0;
}

export function parseReference(input: string): ParsedRef | null {
  const s = cleanCitation(input);
  if (!s) return null;
  const parts: string[] = [];
  // "Isa 63:16b-17; Jer 1:4" (two books) is split on "; <Book>"; plain "; 64:2" stays with the book.
  let book: BookDef | null = null;
  const segs: Segment[] = [];
  for (const chunk of s.split(/;\s*(?=(?:[1-4]\s*)?[A-Za-z])/)) {
    const sb = splitBook(chunk);
    if (!sb) return null;
    const b = findBook(sb[0]);
    if (!b) return null;
    if (book && b.code !== book.code) return null; // one book per reference
    book = b;
    if (!parseNumbers(b, sb[1], segs)) return null;
    parts.push(chunk);
  }
  if (!book) return null;
  return { book, segments: segs, label: formatRef(book, segs) };
}

/** Parse "A or B" alternatives: "Matt 4:12-23 or 4:12-17" → ["Matt 4:12-23", "Matt 4:12-17"]. */
export function splitAlternatives(citation: string): string[] {
  const alts = citation.split(/\s+or\s+|\|/i).map((x) => x.trim()).filter(Boolean);
  if (alts.length < 2) return alts;
  const first = splitBook(cleanCitation(alts[0]));
  return alts.map((a, i) => (i && first && /^[\dA-F]/.test(a) ? `${first[0]} ${a}` : a));
}

export function formatRef(book: BookDef, segs: Segment[]): string {
  const name = book.code === "PSA" && segs.length && segs.every((s) => s.c1 === segs[0].c1) ? "Psalm" : book.name;
  let out = ""; let lastC: number | null = null;
  for (const s of segs) {
    const whole = s.v1 === 1 && s.v2 >= WHOLE;
    let piece: string;
    if (whole) piece = s.c1 === s.c2 ? `${s.c1}` : `${s.c1}–${s.c2}`;
    else if (s.c1 === s.c2) piece = `${lastC === s.c1 ? "" : `${s.c1}:`}${s.v1}${s.v2 !== s.v1 ? `–${s.v2}` : ""}`;
    else piece = `${lastC === s.c1 ? "" : `${s.c1}:`}${s.v1}–${s.c2}:${s.v2}`;
    out += out ? (lastC === s.c1 && !whole ? ", " : "; ") + piece : piece;
    lastC = s.c2;
  }
  return `${name} ${out}`.trim();
}

export function refUrl(book: string, chapter: number, v1?: number, v2?: number) {
  const b = BOOK_BY_CODE.get(book)!;
  return `/bible/${b.slug}/${chapter}${v1 ? `?v=${v1}${v2 && v2 !== v1 ? `-${v2}` : ""}` : ""}${v1 ? `#v${v1}` : ""}`;
}

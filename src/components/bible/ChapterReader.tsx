"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Bookmark, BookmarkCheck, Copy, Share2, X } from "lucide-react";
import { saveBookmarkAction, deleteBookmarkAction } from "@/app/actions/bible";

export type ReaderVerse = { verse: number; verseEnd: number | null; text: string; native: string | null };
type Mark = { id: string; verseStart: number; verseEnd: number };

/**
 * One chapter. Tap verse numbers to select a verse or a range (tap the first, then the last), then copy,
 * share a link (/bible/john/3?v=16-17) or bookmark it. ?v= in the URL highlights and scrolls to the passage.
 */
export function ChapterReader({ book, bookName, chapter, verses, highlight, marks, signedIn, translation }: {
  book: string; bookName: string; chapter: number; verses: ReaderVerse[]; highlight: [number, number] | null;
  marks: Mark[]; signedIn: boolean; translation: string;
}) {
  const [sel, setSel] = useState<[number, number] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!highlight) return;
    const el = document.getElementById(`v${highlight[0]}`);
    el?.scrollIntoView({ block: "center" });
  }, [highlight]);
  useEffect(() => { if (!msg) return; const t = window.setTimeout(() => setMsg(null), 2200); return () => window.clearTimeout(t); }, [msg]);

  const covers = (r: [number, number] | null, v: ReaderVerse) => !!r && v.verse <= r[1] && (v.verseEnd ?? v.verse) >= r[0];
  const marked = (v: ReaderVerse) => marks.some((m) => v.verse <= m.verseEnd && (v.verseEnd ?? v.verse) >= m.verseStart);
  const tap = (v: ReaderVerse) => {
    const end = v.verseEnd ?? v.verse;
    setSel((s) => {
      if (!s) return [v.verse, end];
      if (s[0] === v.verse && s[1] === end) return null;
      if (s[0] === s[1] || (s[1] === (verses.find((x) => x.verse === s[0])?.verseEnd ?? s[0]))) return [Math.min(s[0], v.verse), Math.max(s[1], end)];
      return [v.verse, end];
    });
  };
  const label = sel ? `${bookName} ${chapter}:${sel[0]}${sel[1] !== sel[0] ? `–${sel[1]}` : ""}` : "";
  const text = useMemo(() => sel ? verses.filter((v) => covers(sel, v)).map((v) => v.text).join(" ") : "", [sel, verses]);
  const link = () => `${window.location.origin}${window.location.pathname}?v=${sel![0]}${sel![1] !== sel![0] ? `-${sel![1]}` : ""}`;
  const existing = sel ? marks.find((m) => m.verseStart === sel[0] && m.verseEnd === sel[1]) : undefined;

  const copy = async () => {
    try { await navigator.clipboard.writeText(`“${text}” (${label}, ${translation})\n${link()}`); setMsg("Copied"); } catch { setMsg("Copy failed"); }
  };
  const share = async () => {
    const data = { title: label, text: `“${text.slice(0, 280)}${text.length > 280 ? "…" : ""}” (${label})`, url: link() };
    if (navigator.share) { try { await navigator.share(data); return; } catch { return; } }
    try { await navigator.clipboard.writeText(data.url); setMsg("Link copied"); } catch { setMsg(data.url); }
  };
  const bookmark = () => start(async () => {
    if (!sel) return;
    const r = existing ? await deleteBookmarkAction(existing.id) : await saveBookmarkAction({ book, chapter, verseStart: sel[0], verseEnd: sel[1] });
    setMsg(r?.ok ? (existing ? "Bookmark removed" : "Bookmarked") : r?.error ?? "Failed");
  });

  return (
    <>
      <div className="bible-text" data-testid="chapter-text">
        <p>
          {verses.map((v) => (
            <span key={v.verse} id={`v${v.verse}`} className={`verse ${covers(sel, v) ? "verse-sel" : covers(highlight, v) ? "verse-hl" : ""} ${marked(v) ? "verse-marked" : ""}`}
              title={v.native ? `Douay-Rheims ${chapterlessNative(v.native)}` : undefined}>
              <button type="button" className="verse-num" onClick={() => tap(v)} aria-pressed={covers(sel, v)} aria-label={`Verse ${v.verse}${v.verseEnd ? ` to ${v.verseEnd}` : ""}${marked(v) ? ", bookmarked" : ""}`} data-testid="verse-num">
                {v.verse}{v.verseEnd ? `–${v.verseEnd}` : ""}
              </button>
              {v.text}{" "}
            </span>
          ))}
        </p>
      </div>
      {sel && (
        <div className="reader-bar" role="toolbar" aria-label="Selected verses" data-testid="reader-bar">
          <strong className="px-1 text-sm">{label}</strong>
          <button type="button" className="btn-soft btn-sm" onClick={copy}><Copy className="h-4 w-4" aria-hidden="true" />Copy</button>
          <button type="button" className="btn-soft btn-sm" onClick={share}><Share2 className="h-4 w-4" aria-hidden="true" />Share</button>
          {signedIn ? (
            <button type="button" className="btn-soft btn-sm" onClick={bookmark} disabled={pending} data-testid="bookmark-btn">
              {existing ? <BookmarkCheck className="h-4 w-4" aria-hidden="true" /> : <Bookmark className="h-4 w-4" aria-hidden="true" />}{existing ? "Bookmarked" : "Bookmark"}
            </button>
          ) : (
            <Link href={`/login?next=${encodeURIComponent(`/bible`)}`} className="btn-ghost btn-sm">Sign in to bookmark</Link>
          )}
          <button type="button" className="btn-ghost btn-sm ml-auto" onClick={() => setSel(null)} aria-label="Clear selection"><X className="h-4 w-4" aria-hidden="true" /></button>
          {msg && <span role="status" className="w-full px-1 text-sm text-marian">{msg}</span>}
        </div>
      )}
      {!sel && msg && <p role="status" className="mt-2 text-sm text-marian">{msg}</p>}
    </>
  );
}

const chapterlessNative = (n: string) => n.replace(/,/g, ", ");

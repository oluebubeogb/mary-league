import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ChevronLeft, ChevronRight, Bookmark } from "lucide-react";
import { db, schema } from "@/db";
import { BOOKS, BOOK_BY_SLUG, findBook, vulgatePsalm } from "@/lib/bible/books";
import { chapterVerses, defaultTranslation, translationBooks } from "@/lib/bible/server";
import { getViewer } from "@/lib/auth";
import { ChapterReader } from "@/components/bible/ChapterReader";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ book: string; chapter: string }> }) {
  const p = await params;
  const b = BOOK_BY_SLUG.get(p.book);
  return { title: b ? `${b.code === "PSA" ? "Psalm" : b.name} ${p.chapter} · Bible` : "Bible" };
}

function parseV(v: string | undefined): [number, number] | null {
  const m = /^(\d{1,3})(?:-(\d{1,3}))?$/.exec(v ?? "");
  if (!m) return null;
  const a = +m[1], b = m[2] ? +m[2] : a;
  return b >= a ? [a, b] : null;
}

export default async function ChapterPage({ params, searchParams }: { params: Promise<{ book: string; chapter: string }>; searchParams: Promise<{ v?: string }> }) {
  const [{ book, chapter: cs }, sp] = await Promise.all([params, searchParams]);
  const b = BOOK_BY_SLUG.get(book);
  if (!b) {
    const alt = findBook(decodeURIComponent(book).replace(/-/g, " "));
    if (alt) permanentRedirect(`/bible/${alt.slug}/${cs}${sp.v ? `?v=${encodeURIComponent(sp.v)}` : ""}`);
    notFound();
  }
  const chapter = Number(cs);
  const tr = await defaultTranslation();
  if (!tr || !Number.isInteger(chapter) || chapter < 1) notFound();
  const books = await translationBooks(tr.code);
  const info = books.find((x) => x.code === b.code);
  if (!info || chapter > info.chapters) notFound();
  const [verses, viewer] = await Promise.all([chapterVerses(tr.code, b.code, chapter), getViewer()]);
  const marks = viewer ? await db.select({ id: schema.bibleBookmarks.id, verseStart: schema.bibleBookmarks.verseStart, verseEnd: schema.bibleBookmarks.verseEnd }).from(schema.bibleBookmarks)
    .where(and(eq(schema.bibleBookmarks.userId, viewer.id), eq(schema.bibleBookmarks.book, b.code), eq(schema.bibleBookmarks.chapter, chapter))) : [];

  // Previous / next chapter, across books.
  const idx = BOOKS.findIndex((x) => x.code === b.code);
  const prev = chapter > 1 ? { slug: b.slug, c: chapter - 1, name: b.name } : idx > 0 ? (() => { const pb = BOOKS[idx - 1]; const n = books.find((x) => x.code === pb.code)?.chapters ?? 1; return { slug: pb.slug, c: n, name: pb.name }; })() : null;
  const next = chapter < info.chapters ? { slug: b.slug, c: chapter + 1, name: b.name } : idx < BOOKS.length - 1 ? { slug: BOOKS[idx + 1].slug, c: 1, name: BOOKS[idx + 1].name } : null;
  const title = b.code === "PSA" ? `Psalm ${chapter}` : `${b.name} ${chapter}`;
  const vul = b.code === "PSA" ? vulgatePsalm(chapter) : null;

  return (
    <div className="container-page max-w-3xl py-8">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/bible/${b.slug}`} className="btn-ghost btn-sm"><ChevronLeft className="h-4 w-4" aria-hidden="true" />{b.name}</Link>
        {viewer && <Link href="/bible/bookmarks" className="btn-ghost btn-sm ml-auto"><Bookmark className="h-4 w-4" aria-hidden="true" />Bookmarks</Link>}
      </div>
      <h1 className="section-title mt-3" data-testid="chapter-title">{title}</h1>
      <p className="muted text-sm">
        {tr.shortName}{b.douay !== b.name ? ` · Douay: ${b.douay}` : ""}{vul && vul !== String(chapter) ? ` · Douay/Vulgate Psalm ${vul}` : ""}
        {b.code === "TOB" ? " · The Douay Tobit follows the Latin Vulgate, which differs from the Greek text of modern Bibles." : ""}
      </p>
      <p className="muted mt-1 text-sm">Tap a verse number to select it; tap another to select a range.</p>
      <div className="mt-5">
        <ChapterReader book={b.code} bookName={b.code === "PSA" ? "Psalm" : b.name} chapter={chapter} translation={tr.shortName}
          verses={verses.map((v) => ({ verse: v.verse, verseEnd: v.verseEnd, text: v.text, native: v.native }))}
          highlight={parseV(sp.v)} marks={marks} signedIn={!!viewer} />
      </div>
      <nav className="mt-8 flex items-center justify-between gap-2" aria-label="Chapters">
        {prev ? <Link href={`/bible/${prev.slug}/${prev.c}`} className="btn-soft btn-sm" rel="prev"><ChevronLeft className="h-4 w-4" aria-hidden="true" />{prev.name} {prev.c}</Link> : <span />}
        {next ? <Link href={`/bible/${next.slug}/${next.c}`} className="btn-soft btn-sm" rel="next" data-testid="next-chapter">{next.name} {next.c}<ChevronRight className="h-4 w-4" aria-hidden="true" /></Link> : <span />}
      </nav>
    </div>
  );
}

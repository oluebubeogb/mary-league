import Link from "next/link";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { Bookmark, ChevronLeft } from "lucide-react";
import { db, schema } from "@/db";
import { getViewer } from "@/lib/auth";
import { BOOK_BY_CODE } from "@/lib/bible/books";
import { bookmarksFor, defaultTranslation } from "@/lib/bible/server";
import { RemoveBookmark } from "@/components/bible/RemoveBookmark";

export const metadata = { title: "My Bible bookmarks" };
export const dynamic = "force-dynamic";

export default async function Bookmarks() {
  const v = await getViewer();
  if (!v) redirect("/login?next=/bible/bookmarks");
  const [marks, tr] = await Promise.all([bookmarksFor(v.id), defaultTranslation()]);
  const texts = new Map<string, string>();
  for (const m of marks.slice(0, 200)) {
    const rows = await db.select({ text: schema.bibleVerses.text }).from(schema.bibleVerses).where(and(
      eq(schema.bibleVerses.translation, tr?.code ?? "dra"), eq(schema.bibleVerses.book, m.book), eq(schema.bibleVerses.chapter, m.chapter),
      sql`${schema.bibleVerses.verse} <= ${m.verseEnd} and coalesce(${schema.bibleVerses.verseEnd}, ${schema.bibleVerses.verse}) >= ${m.verseStart}`,
    )).orderBy(schema.bibleVerses.verse);
    texts.set(m.id, rows.map((r) => r.text).join(" "));
  }
  return (
    <div className="container-page max-w-3xl py-8">
      <Link href="/bible" className="btn-ghost btn-sm"><ChevronLeft className="h-4 w-4" aria-hidden="true" />Bible</Link>
      <h1 className="section-title mt-3 flex items-center gap-2"><Bookmark className="h-6 w-6 text-marian" aria-hidden="true" />My bookmarks</h1>
      {!marks.length ? (
        <p className="muted mt-4">No bookmarks yet. Open a chapter, tap a verse number and choose <strong>Bookmark</strong>.</p>
      ) : (
        <ul className="mt-5 space-y-3" data-testid="bookmark-list">
          {marks.map((m) => {
            const b = BOOK_BY_CODE.get(m.book)!;
            const label = `${b.code === "PSA" ? "Psalm" : b.name} ${m.chapter}:${m.verseStart}${m.verseEnd !== m.verseStart ? `–${m.verseEnd}` : ""}`;
            const t = texts.get(m.id) ?? "";
            return (
              <li key={m.id} className="card flex items-start gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <Link href={`/bible/${b.slug}/${m.chapter}?v=${m.verseStart}${m.verseEnd !== m.verseStart ? `-${m.verseEnd}` : ""}`} className="font-semibold">{label}</Link>
                  <p className="mt-1 font-serif text-navy/85">{t.length > 320 ? `${t.slice(0, 320)}…` : t}</p>
                  {m.note && <p className="muted mt-1 text-sm">{m.note}</p>}
                </div>
                <RemoveBookmark id={m.id} label={label} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

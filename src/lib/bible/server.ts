import { db, schema } from "@/db";
import { and, asc, eq, sql } from "drizzle-orm";
import { cache } from "react";
import { BOOK_BY_CODE } from "./books";
import type { Segment } from "./reference";

export type Verse = { book: string; chapter: number; verse: number; verseEnd: number | null; text: string; native: string | null };

export const defaultTranslation = cache(async () => {
  const [t] = await db.select().from(schema.bibleTranslations).where(and(eq(schema.bibleTranslations.enabled, true), eq(schema.bibleTranslations.isDefault, true))).limit(1);
  if (t) return t;
  const [any] = await db.select().from(schema.bibleTranslations).where(eq(schema.bibleTranslations.enabled, true)).limit(1);
  return any ?? null;
});

export const translationBooks = cache(async (translation: string) =>
  db.select().from(schema.bibleBooks).where(eq(schema.bibleBooks.translation, translation)).orderBy(asc(schema.bibleBooks.position)));

const cols = { book: schema.bibleVerses.book, chapter: schema.bibleVerses.chapter, verse: schema.bibleVerses.verse, verseEnd: schema.bibleVerses.verseEnd, text: schema.bibleVerses.text, native: schema.bibleVerses.native };

export async function chapterVerses(translation: string, book: string, chapter: number): Promise<Verse[]> {
  return db.select(cols).from(schema.bibleVerses)
    .where(and(eq(schema.bibleVerses.translation, translation), eq(schema.bibleVerses.book, book), eq(schema.bibleVerses.chapter, chapter)))
    .orderBy(asc(schema.bibleVerses.verse));
}

/**
 * Verses for a cited passage. A stored row may cover several verses (verse..verseEnd) where the Douay text
 * joins verses that modern Bibles split, so rows are matched by overlap with the cited range.
 */
export async function segmentVerses(translation: string, seg: Segment): Promise<Verse[]> {
  const v = schema.bibleVerses;
  return db.select(cols).from(v).where(and(
    eq(v.translation, translation), eq(v.book, seg.book),
    sql`(${v.chapter} > ${seg.c1} or (${v.chapter} = ${seg.c1} and coalesce(${v.verseEnd}, ${v.verse}) >= ${seg.v1}))`,
    sql`(${v.chapter} < ${seg.c2} or (${v.chapter} = ${seg.c2} and ${v.verse} <= ${seg.v2}))`,
  )).orderBy(asc(v.chapter), asc(v.verse));
}

export async function passage(translation: string, segs: Segment[]): Promise<{ seg: Segment; verses: Verse[] }[]> {
  const out = [];
  for (const seg of segs) out.push({ seg, verses: await segmentVerses(translation, seg) });
  return out;
}

export async function searchVerses(translation: string, q: string, limit = 20, offset = 0) {
  const rows = await db.execute(sql`
    select book, chapter, verse, verse_end as "verseEnd", text,
      ts_headline('english', text, websearch_to_tsquery('english', ${q}), 'StartSel=<mark>,StopSel=</mark>,MaxWords=40,MinWords=20') as snippet,
      ts_rank(search_tsv, websearch_to_tsquery('english', ${q})) as rank
    from bible_verses where translation = ${translation} and search_tsv @@ websearch_to_tsquery('english', ${q})
    order by rank desc, book, chapter, verse limit ${limit} offset ${offset}`);
  return rows as unknown as (Verse & { snippet: string; rank: number })[];
}

export async function bookmarksFor(userId: string) {
  return db.select().from(schema.bibleBookmarks).where(eq(schema.bibleBookmarks.userId, userId)).orderBy(sql`${schema.bibleBookmarks.createdAt} desc`);
}

export function bookName(code: string) { return BOOK_BY_CODE.get(code)?.name ?? code; }

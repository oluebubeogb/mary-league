"use server";
import { refresh } from "next/cache";
import { db, schema } from "@/db";
import { and, eq } from "drizzle-orm";
import { attempt, fail, requireViewer, type ActionState } from "@/lib/guard";
import { BOOK_BY_CODE } from "@/lib/bible/books";
import { rateLimit } from "@/lib/ratelimit";

/** Save a verse or a range as a bookmark (any signed-in member). Saving the same range again updates its note. */
export async function saveBookmarkAction(input: { book: string; chapter: number; verseStart: number; verseEnd: number; note?: string }): Promise<ActionState> {
  return attempt(async () => {
    const v = await requireViewer();
    if (!(await rateLimit(`bookmark:${v.id}`, 60, 600))) fail("Too many bookmarks at once. Wait a few minutes.");
    const b = BOOK_BY_CODE.get(String(input.book));
    const chapter = Math.trunc(Number(input.chapter)), vs = Math.trunc(Number(input.verseStart)), ve = Math.trunc(Number(input.verseEnd));
    if (!b || !(chapter >= 1 && chapter <= 150) || !(vs >= 1 && ve >= vs && ve <= 200)) fail("That passage doesn't exist.");
    const note = String(input.note ?? "").trim().slice(0, 500);
    const count = await db.$count(schema.bibleBookmarks, eq(schema.bibleBookmarks.userId, v.id));
    if (count >= 1000) fail("You have 1,000 bookmarks. Remove some first.");
    await db.insert(schema.bibleBookmarks).values({ userId: v.id, book: b!.code, chapter, verseStart: vs, verseEnd: ve, note })
      .onConflictDoUpdate({ target: [schema.bibleBookmarks.userId, schema.bibleBookmarks.book, schema.bibleBookmarks.chapter, schema.bibleBookmarks.verseStart, schema.bibleBookmarks.verseEnd], set: { note } });
    refresh();
    return { ok: true, message: "Bookmarked." };
  });
}

export async function deleteBookmarkAction(id: string): Promise<ActionState> {
  return attempt(async () => {
    const v = await requireViewer();
    await db.delete(schema.bibleBookmarks).where(and(eq(schema.bibleBookmarks.id, String(id)), eq(schema.bibleBookmarks.userId, v.id)));
    refresh();
    return { ok: true, message: "Bookmark removed." };
  });
}

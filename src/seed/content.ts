/**
 * Imports the bundled Bible text (data/bible/*.json.gz) and lectionary citations (data/lectionary/olm.json)
 * into Postgres. Idempotent: each file's SHA-256 is stored as the version and an unchanged file is skipped.
 * Called by `npm run db:seed`; also `npm run content:import [--force]` on its own.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { db, schema, sql } from "@/db";
import { eq } from "drizzle-orm";
import type { LectionaryReading } from "@/db/schema";
import { BOOK_BY_CODE, BOOK_POSITION } from "@/lib/bible/books";

const DATA = path.join(process.cwd(), "data");
const sha = (b: Buffer) => crypto.createHash("sha256").update(b).digest("hex").slice(0, 16);

type BibleFile = {
  meta: { code: string; name: string; shortName: string; language?: string; license: string; source: string; sourceUrl: string; versification: string };
  books: { code: string; chapters: number; verseCounts: number[] }[];
  verses: [string, number, number, number, string, string][];
};

export async function importBible(file: string, force = false) {
  const raw = fs.readFileSync(file);
  const version = sha(raw);
  const data = JSON.parse(zlib.gunzipSync(raw).toString("utf8")) as BibleFile;
  const m = data.meta;
  const [cur] = await db.select().from(schema.bibleTranslations).where(eq(schema.bibleTranslations.code, m.code));
  if (cur?.version === version && !force) return { code: m.code, skipped: true, verses: 0 };
  await db.transaction(async (tx) => {
    const values = { name: m.name, shortName: m.shortName, language: m.language ?? "en", license: m.license, source: m.source, sourceUrl: m.sourceUrl, versification: m.versification, version, importedAt: new Date() };
    await tx.insert(schema.bibleTranslations).values({ code: m.code, isDefault: m.code === "dra", enabled: true, ...values })
      .onConflictDoUpdate({ target: schema.bibleTranslations.code, set: values });
    await tx.delete(schema.bibleVerses).where(eq(schema.bibleVerses.translation, m.code));
    await tx.delete(schema.bibleBooks).where(eq(schema.bibleBooks.translation, m.code));
    await tx.insert(schema.bibleBooks).values(data.books.map((b) => ({
      translation: m.code, code: b.code, position: BOOK_POSITION.get(b.code)!, name: BOOK_BY_CODE.get(b.code)!.name, chapters: b.chapters, verseCounts: b.verseCounts,
    })));
    for (let i = 0; i < data.verses.length; i += 2000) {
      await tx.insert(schema.bibleVerses).values(data.verses.slice(i, i + 2000).map(([book, chapter, verse, verseEnd, text, native]) => ({
        translation: m.code, book, chapter, verse, verseEnd: verseEnd || null, text, native: native || null,
      })));
    }
  });
  return { code: m.code, skipped: false, verses: data.verses.length };
}

type OlmFile = {
  meta: { code: string; name: string; translation: string; license: string; attribution: string };
  dates: { date: string; celebration: string; title: string; readings: LectionaryReading[] }[];
  keys: { key: string; cycle: string; title: string; readings: LectionaryReading[] }[];
};

export async function importLectionary(file: string, force = false) {
  const raw = fs.readFileSync(file);
  const version = sha(raw);
  const data = JSON.parse(raw.toString("utf8")) as OlmFile;
  const m = data.meta;
  const [cur] = await db.select().from(schema.lectionarySources).where(eq(schema.lectionarySources.code, m.code));
  if (cur?.version === version && !force) return { code: m.code, skipped: true, rows: 0 };
  await db.transaction(async (tx) => {
    const values = { name: m.name, translation: m.translation, license: m.license, attribution: m.attribution, version, importedAt: new Date() };
    // A licensed lectionary imported later can set isDefault; this bundled one only becomes default when nothing else is.
    const [other] = await tx.select().from(schema.lectionarySources).where(eq(schema.lectionarySources.isDefault, true));
    await tx.insert(schema.lectionarySources).values({ code: m.code, isDefault: !other || other.code === m.code, ...values })
      .onConflictDoUpdate({ target: schema.lectionarySources.code, set: values });
    await tx.delete(schema.lectionaryDays).where(eq(schema.lectionaryDays.source, m.code));
    const rows = [
      ...data.dates.map((d) => ({ source: m.code, day: d.date, celebration: d.celebration, title: d.title, readings: d.readings })),
      ...data.keys.map((k) => ({ source: m.code, key: k.key, cycle: k.cycle, title: k.title, readings: k.readings })),
    ];
    for (let i = 0; i < rows.length; i += 500) await tx.insert(schema.lectionaryDays).values(rows.slice(i, i + 500));
  });
  return { code: m.code, skipped: false, rows: data.dates.length + data.keys.length };
}

/** Rebuilds the typo-tolerance word list used by search ("did you mean"). */
export async function refreshSearchTerms() {
  await sql`refresh materialized view concurrently search_terms`;
}

export async function importContent(force = false) {
  const out: string[] = [];
  let changed = false;
  const bibleDir = path.join(DATA, "bible");
  for (const f of fs.existsSync(bibleDir) ? fs.readdirSync(bibleDir).filter((x) => x.endsWith(".json.gz")).sort() : []) {
    const r = await importBible(path.join(bibleDir, f), force);
    out.push(r.skipped ? `${r.code} unchanged` : `${r.code} ${r.verses} verses`); changed ||= !r.skipped;
  }
  const olm = path.join(DATA, "lectionary", "olm.json");
  if (fs.existsSync(olm)) {
    const r = await importLectionary(olm, force);
    out.push(r.skipped ? `${r.code} unchanged` : `${r.code} ${r.rows} rows`); changed ||= !r.skipped;
  }
  if (changed) await refreshSearchTerms();
  console.log(`[content] ${out.join(", ") || "no data files found"}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await importContent(process.argv.includes("--force"));
  await sql.end();
}

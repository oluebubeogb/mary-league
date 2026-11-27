import { db, schema } from "@/db";
import { and, desc, eq } from "drizzle-orm";
import type { RosaryBundle, Lang } from "@/lib/rosary";
import { createHash } from "crypto";

export async function buildBundle(lang: Lang): Promise<RosaryBundle> {
  const rows = await db.select().from(schema.rosaryTexts).where(eq(schema.rosaryTexts.language, lang)).orderBy(desc(schema.rosaryTexts.version));
  const texts: RosaryBundle["texts"] = {};
  for (const r of rows) if (!texts[r.prayerKey]) texts[r.prayerKey] = { key: r.prayerKey, title: r.title, text: r.text, meditation: r.meditation, isDraft: r.isDraft, version: r.version, source: r.source };
  const audioRows = await db.select().from(schema.rosaryAudio).where(and(eq(schema.rosaryAudio.language, lang), eq(schema.rosaryAudio.status, "approved"))).orderBy(desc(schema.rosaryAudio.createdAt));
  const audio: RosaryBundle["audio"] = {};
  // Prefer a human voice over the computer voice.
  for (const a of [...audioRows.filter((x) => x.source === "human"), ...audioRows.filter((x) => x.source === "tts")]) {
    if (!audio[a.prayerKey]) audio[a.prayerKey] = { key: a.prayerKey, m4a: `/media/${a.key}.m4a`, ogg: `/media/${a.key}.ogg`, source: a.source as "human" | "tts", credit: a.voiceCredit };
  }
  const version = createHash("sha1").update(JSON.stringify([texts, audio])).digest("hex").slice(0, 12);
  return { language: lang, version, texts, audio };
}

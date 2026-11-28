import { db, schema } from "@/db";
import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";
import type { RosaryBundle, Lang, MenuLanguage } from "@/lib/rosary";
import type { Unit, RosaryLanguage } from "@/db/schema";
import { createHash } from "crypto";
import { cache } from "react";
import { displayName, languageChain, sortForMenu } from "@/lib/languages";
import { pathIds } from "@/lib/units";

export const getLanguages = cache(async (all = false): Promise<RosaryLanguage[]> => {
  const rows = await db.select().from(schema.rosaryLanguages).orderBy(asc(schema.rosaryLanguages.sortOrder), asc(schema.rosaryLanguages.name));
  return sortForMenu(all ? rows : rows.filter((r) => r.enabled));
});

export async function menuLanguages(): Promise<MenuLanguage[]> {
  const all = await getLanguages();
  return all.map((l) => ({ code: l.code, label: displayName(l, all), native: l.nativeName, parentCode: l.parentCode }));
}

export async function languageLabel(code: string): Promise<string> {
  const all = await getLanguages(true);
  const l = all.find((x) => x.code === code);
  return l ? displayName(l, all) : code;
}

export async function isKnownLanguage(code: string) {
  return (await getLanguages()).some((l) => l.code === code);
}

/**
 * Texts for a language (a dialect falls back to its language, then English) plus the best approved
 * recording of each prayer for this unit: the unit's own voices first, then its parish/deanery/diocese/
 * province above it, then the platform default. Same-dialect recordings beat the parent language's.
 */
export async function buildBundle(lang: Lang, unit: Unit | null = null): Promise<RosaryBundle> {
  const all = await getLanguages(true);
  const chain = languageChain(lang, all);
  const textLangs = [...chain, ...(chain.includes("en") ? [] : ["en"])];
  const rows = await db.select().from(schema.rosaryTexts).where(inArray(schema.rosaryTexts.language, textLangs)).orderBy(desc(schema.rosaryTexts.version));
  const texts: RosaryBundle["texts"] = {};
  for (const l of textLangs) for (const r of rows) if (r.language === l && !texts[r.prayerKey]) texts[r.prayerKey] = { key: r.prayerKey, title: r.title, text: r.text, meditation: r.meditation, isDraft: r.isDraft, version: r.version, source: r.source };

  const unitIds = unit ? pathIds(unit.path) : [];
  const audioRows = await db.select({ a: schema.rosaryAudio, unitName: schema.units.name, depth: schema.units.depth }).from(schema.rosaryAudio)
    .leftJoin(schema.units, eq(schema.units.id, schema.rosaryAudio.unitId))
    .where(and(inArray(schema.rosaryAudio.language, chain), eq(schema.rosaryAudio.status, "approved"),
      unitIds.length ? or(isNull(schema.rosaryAudio.unitId), inArray(schema.rosaryAudio.unitId, unitIds)) : isNull(schema.rosaryAudio.unitId)))
    .orderBy(desc(schema.rosaryAudio.createdAt));
  const rank = (x: (typeof audioRows)[number]) => [
    chain.indexOf(x.a.language),
    x.a.unitId ? -(x.depth ?? 0) : 1, // deepest unit first, platform default last
    x.a.source === "human" ? 0 : 1, // a human voice beats the computer voice
  ];
  const sorted = [...audioRows].sort((p, q) => { const a = rank(p), b = rank(q); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; });
  const audio: RosaryBundle["audio"] = {};
  for (const { a, unitName } of sorted) {
    if (!audio[a.prayerKey]) audio[a.prayerKey] = { key: a.prayerKey, m4a: `/media/${a.key}.m4a`, ogg: `/media/${a.key}.ogg`, source: a.source as "human" | "tts", credit: a.voiceCredit, unitName: unitName ?? null, language: a.language };
  }
  const u = unit && unit.level !== "national" ? { id: unit.id, name: unit.name } : null;
  const version = createHash("sha1").update(JSON.stringify([texts, audio, u])).digest("hex").slice(0, 12);
  return { language: lang, version, texts, audio, unit: u };
}

import { db, schema } from "@/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { LectionaryReading } from "@/db/schema";
import { liturgicalDay, calendarId, type LiturgicalDay, type CalendarId } from "./calendar";
import { parseReference, type ParsedRef } from "@/lib/bible/reference";
import { defaultTranslation, passage, type Verse } from "@/lib/bible/server";
import { responseFor } from "./responses";
import { asRefrain } from "./prose";

export type PsalmResponse = { text: string; citation: string; derived: boolean };
export type ResolvedText = { citation: string; ref: ParsedRef | null; label: string; parts: { verses: Verse[] }[]; partial: string[]; licensedHtml?: string | null };
export type ResolvedReading = LectionaryReading & { main: ResolvedText; alts: ResolvedText[]; notes: string[]; response?: PsalmResponse };
export type DayReadings = {
  day: LiturgicalDay;
  readings: ResolvedReading[];
  /** "date": exact data for this date; "key": the readings for this celebration in this cycle; "none": no data. */
  origin: "date" | "key" | "none";
  sourceName: string | null; attribution: string | null;
  translation: { code: string; name: string; shortName: string; license: string } | null;
  notes: string[];
  compareUrl: string;
  /** Lent and the Triduum before the Easter Vigil: acclamation without Alleluia. */
  noAlleluia: boolean;
};

/** The USCCB page for the same date (optional "compare" link; we do not copy its text). */
export function usccbUrl(dateIso: string) {
  const [y, m, d] = dateIso.split("-");
  return `https://bible.usccb.org/bible/readings/${m}${d}${y.slice(2)}.cfm`;
}

const NOTE_TOBIT = "Tobit: the Douay-Rheims follows the longer Latin (Vulgate) text, which is numbered differently from the Greek text the lectionary uses. The verses shown are matched as closely as possible.";
const NOTE_SIRACH = "Sirach: the Douay-Rheims numbering differs from modern Bibles here; verses were matched to modern numbers automatically.";
const NOTE_ESTHER = "Esther: the Greek additions are printed in the Douay-Rheims at the end of the book (chapters 10–16), so these verses are shown from there.";
const NOTE_PARTIAL = "The lectionary reads only part of the marked verses (a, b, c…); whole verses are shown.";

async function sourceRow() {
  const [s] = await db.select().from(schema.lectionarySources).where(eq(schema.lectionarySources.isDefault, true)).limit(1);
  return s ?? null;
}

export async function findDayRow(source: string, day: LiturgicalDay) {
  const [byDate] = await db.select().from(schema.lectionaryDays).where(and(eq(schema.lectionaryDays.source, source), eq(schema.lectionaryDays.day, day.date)));
  if (byDate && byDate.celebration === day.key) return { row: byDate, origin: "date" as const, weekdayFallback: false, otherCelebration: null };
  const cycles = [...new Set([day.cycle, day.sundayCycle, day.weekdayCycle, ""])];
  const isMemorial = day.rank === "memorial" || day.rank === "optional-memorial" || (day.key.startsWith("S-") && day.rank !== "solemnity" && day.rank !== "feast");
  const keys = isMemorial ? [day.key, day.temporalKey] : [day.key];
  const rows = await db.select().from(schema.lectionaryDays).where(and(eq(schema.lectionaryDays.source, source), isNull(schema.lectionaryDays.day), inArray(schema.lectionaryDays.key, keys)));
  for (const k of keys) for (const c of cycles) {
    const r = rows.find((x) => x.key === k && x.cycle === c);
    if (r) return { row: r, origin: "key" as const, weekdayFallback: k !== day.key, otherCelebration: null };
  }
  // The published list for this date keeps a different celebration (e.g. a US memorial): still the best we have.
  if (byDate) return { row: byDate, origin: "date" as const, weekdayFallback: false, otherCelebration: byDate.title };
  return null;
}

export async function readingsFor(dateIso: string, cal: CalendarId = calendarId()): Promise<DayReadings> {
  const day = liturgicalDay(dateIso, cal);
  const [src, tr] = await Promise.all([sourceRow(), defaultTranslation()]);
  const base: DayReadings = {
    day, readings: [], origin: "none", sourceName: src?.name ?? null, attribution: src?.attribution ?? null,
    translation: tr ? { code: tr.code, name: tr.name, shortName: tr.shortName, license: tr.license } : null, notes: [], compareUrl: usccbUrl(dateIso),
    noAlleluia: day.season === "lent" || (day.season === "paschal-triduum" && day.key !== "EASTER-VIGIL"),
  };
  if (!src || !tr) return base;
  const found = await findDayRow(src.code, day);
  if (!found) return base;
  const licensed = await db.select().from(schema.lectionaryTexts).where(eq(schema.lectionaryTexts.dayId, found.row.id));
  const notes = new Set<string>();
  if (found.otherCelebration) notes.add(`These readings were published for this date in another calendar (${found.otherCelebration}); on an ordinary weekday they are usually the same.`);
  if (found.weekdayFallback) notes.add(`The readings of the weekday are shown. ${day.title} may have readings of its own; the celebrant may choose them.`);
  const resolve = async (citation: string, slot: string, option: number): Promise<ResolvedText> => {
    const ref = parseReference(citation);
    const lic = licensed.find((l) => l.slot === slot && l.option === option);
    if (!ref) return { citation, ref: null, label: citation, parts: [], partial: [], licensedHtml: lic?.html ?? null };
    const parts = await passage(tr.code, ref.segments);
    if (ref.book.code === "TOB") notes.add(NOTE_TOBIT);
    if (ref.book.code === "SIR") notes.add(NOTE_SIRACH);
    if (ref.book.code === "EST" && ref.segments.some((s) => s.c1 >= 10 && s.c1 <= 16 && !(s.c1 === 10 && s.v1 < 4))) notes.add(NOTE_ESTHER);
    const partial = ref.segments.flatMap((s) => s.partial);
    if (partial.length) notes.add(NOTE_PARTIAL);
    return { citation, ref, label: ref.label, parts: parts.map((p) => ({ verses: p.verses })), partial, licensedHtml: lic?.html ?? null };
  };
  const readings: ResolvedReading[] = [];
  for (const r of found.row.readings) {
    const main = await resolve(r.citation, r.slot, 0);
    const alts: ResolvedText[] = [];
    for (const [i, a] of (r.alternatives ?? []).entries()) alts.push(await resolve(a, r.slot, i + 1));
    let response: PsalmResponse | undefined;
    if (r.slot === "psalm") {
      const pick = responseFor(r.citation);
      if (pick) {
        const pref = parseReference(pick.citation);
        const verses = pref ? (await passage(tr.code, pref.segments)).flatMap((p) => p.verses) : [];
        const text = verses[0] ? asRefrain(verses[0].text) : "";
        if (text) {
          response = { text, citation: pick.citation, derived: pick.derived };
          if (pick.derived) notes.add("A psalm response was taken from a verse of this psalm in the Douay-Rheims; the official lectionary refrain may be worded differently.");
        }
      }
    }
    readings.push({ ...r, main, alts, notes: [], response });
  }
  if (!readings.some((r) => r.slot === "alleluia")) {
    const g = readings.find((r) => r.slot === "gospel");
    const v = g?.main.parts[0]?.verses[0];
    if (g && v) {
      const citation = `${g.main.ref?.book.short ?? g.citation.split(" ")[0]} ${v.chapter}:${v.verse}`;
      const pref = parseReference(citation);
      readings.splice(Math.max(0, readings.findIndex((r) => r.slot === "gospel")), 0, {
        slot: "alleluia", label: "Gospel Acclamation", citation,
        main: { citation, ref: pref, label: pref?.label ?? citation, parts: [{ verses: [v] }], partial: [] },
        alts: [], notes: [],
      });
      notes.add("A Gospel acclamation verse was taken from this day's Gospel in the Douay-Rheims; the official verse may differ.");
    }
  }
  return { ...base, readings, origin: found.origin, notes: [...notes] };
}

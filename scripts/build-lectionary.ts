/**
 * Builds data/lectionary/olm.json: Mass reading CITATIONS (no text) for the Ordinary Form lectionary.
 *
 *   npx tsx scripts/build-lectionary.ts            (reads data/lectionary/source/)
 *
 * Sources (citations only, both permissively licensed; see CREDITS.md):
 *  - ambo liturgical calendars (MIT), "united-states" 2026 and 2027: one row per date. The US calendar
 *    moves the Epiphany, the Ascension and Corpus Christi to Sunday, as Nigeria does.
 *  - LitCal LiturgicalCalendarAPI lectionary files (Apache-2.0): fills keys ambo does not cover
 *    (Year A Sundays of Advent 2025, seasonal weekdays, some Ordinary Time weekdays).
 *
 * Every date row is matched to our own calendar (src/lib/liturgy/calendar.ts). The app uses a date row only
 * when its matched celebration equals the celebration of the day in the configured calendar; otherwise it
 * uses the key rows (Proper of Time key + cycle, or a feast/solemnity "S-MMDD"), which repeat every year.
 * Every citation must parse (src/lib/bible/reference.ts) or the build fails.
 */
import fs from "node:fs";
import path from "node:path";
import { liturgicalDay, shiftDate, type LiturgicalDay } from "../src/lib/liturgy/calendar";
import { parseReference, splitAlternatives } from "../src/lib/bible/reference";
import type { LectionaryReading } from "../src/db/schema";

const SRC = path.join(process.cwd(), "data/lectionary/source");
const OUT = path.join(process.cwd(), "data/lectionary/olm.json");

type Row = { title: string; readings: LectionaryReading[]; acclamation?: string };
const dates: Record<string, Row & { celebration: string }> = {};
const keys: Record<string, Row & { from: string; sundayCycle?: string }> = {};
const problems: string[] = [];

function reading(slot: LectionaryReading["slot"], label: string, raw: string): LectionaryReading | null {
  const alts = splitAlternatives(raw.trim());
  if (!alts.length || !alts[0]) return null;
  for (const a of alts) if (!parseReference(a)) problems.push(`unparsed citation "${a}" (${label})`);
  return alts.length > 1 ? { slot, label, citation: alts[0], alternatives: alts.slice(1) } : { slot, label, citation: alts[0] };
}

// --------------------------------------------------------------------------- ambo (exact dates)
const ORD = ["", "First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh"];
function amboReadings(list: { id: string; citation: string }[]): LectionaryReading[] {
  const out: LectionaryReading[] = [];
  for (const r of list) {
    let x: LectionaryReading | null = null;
    const m = r.id.match(/^old-testament-(reading|psalm)-(\d)$/);
    if (r.id === "first-reading") x = reading("first", "First Reading", r.citation);
    else if (r.id === "responsorial-psalm") x = reading("psalm", "Responsorial Psalm", r.citation);
    else if (r.id === "second-reading") x = reading("second", "Second Reading", r.citation);
    else if (r.id === "gospel") x = reading("gospel", "Gospel", r.citation);
    else if (r.id === "epistle") x = reading("second", "Epistle", r.citation);
    else if (m && m[1] === "reading") x = reading("vigil", `${ORD[+m[2]]} Reading`, r.citation);
    else if (m && +m[2] === 8) x = reading("psalm", "Responsorial Psalm (after the Epistle)", r.citation);
    else if (m) x = reading("psalm", `Responsorial Psalm (after the ${ORD[+m[2]]} Reading)`, r.citation);
    else problems.push(`unknown ambo reading id ${r.id}`);
    if (x) out.push(x);
  }
  return out;
}
const isTemporalOrFeast = (d: LiturgicalDay) =>
  !d.key.startsWith("S-") ? !["MARY-MOTHER-CHURCH", "IMMACULATE-HEART"].includes(d.key) : d.rank === "solemnity" || d.rank === "feast";
const same = (a: LectionaryReading[], b: LectionaryReading[]) => JSON.stringify(a.map((r) => parseReference(r.citation)?.label)) === JSON.stringify(b.map((r) => parseReference(r.citation)?.label));

const AMBO_FILES = fs.readdirSync(SRC).filter((f) => /^united-states-\d{4}\.json$/.test(f)).sort();
const weak: { key: string; cycleOf: LiturgicalDay; readings: LectionaryReading[]; date: string }[] = [];
for (const f of AMBO_FILES) {
  const file = JSON.parse(fs.readFileSync(path.join(SRC, f), "utf8"));
  for (const x of file.days) {
    const readings = amboReadings(x.readings ?? []);
    if (!readings.length) { problems.push(`${x.date}: no readings`); continue; }
    const d = liturgicalDay(x.date, "us-test");
    const matched = d.title === x.celebration.title.en;
    dates[x.date] = { celebration: matched ? d.key : `US:${x.celebration.title.en}`, title: x.celebration.title.en, readings };
    if (matched && isTemporalOrFeast(d)) {
      const k = `${d.key}|${d.cycle}`;
      const byYear = `${d.key}|${d.sundayCycle}`;
      if (keys[byYear] && d.cycle === "") { /* already split by Sunday cycle */ }
      else if (!keys[k]) keys[k] = { title: d.title, readings, from: `ambo ${x.date}`, sundayCycle: d.sundayCycle };
      else if (!same(keys[k].readings, readings)) {
        // Same day, different readings in another year (e.g. the Transfiguration gospel, the Easter Vigil
        // gospel): the readings follow the Sunday cycle, so keep one row per cycle.
        const first = keys[k]; delete keys[k];
        keys[`${d.key}|${first.sundayCycle}`] = first;
        keys[byYear] = { title: d.title, readings, from: `ambo ${x.date}`, sundayCycle: d.sundayCycle };
        problems.push(`note: ${k} split by Sunday cycle (${first.from} / ${x.date})`);
      }
    }
    // Memorials keep their readings on their date. For other years the weekday underneath needs readings too;
    // the US lectionary prints the weekday readings on most memorials, so these are used as a last resort.
    else if (matched || x.celebration.rank.code === "weekday") weak.push({ key: d.temporalKey, cycleOf: d, readings, date: x.date });
  }
}

// --------------------------------------------------------------------------- LitCal (gap fill by key)
const DOW: Record<string, string> = { Monday: "MON", Tuesday: "TUE", Wednesday: "WED", Thursday: "THU", Friday: "FRI", Saturday: "SAT" };
const pad = (n: string) => n.padStart(2, "0");
function litcalKey(name: string): string | null {
  let m;
  if ((m = name.match(/^Advent(\d)$/))) return `ADV-${m[1]}-SUN`;
  if ((m = name.match(/^Lent(\d)$/))) return `LENT-${m[1]}-SUN`;
  if ((m = name.match(/^Easter(\d)$/))) return `EASTER-${m[1]}-SUN`;
  if ((m = name.match(/^OrdSunday(\d+)$/))) return `OT-${pad(m[1])}-SUN`;
  const fixed: Record<string, string> = {
    Christmas: "CHRISTMAS", HolyFamily: "HOLY-FAMILY", MaryMotherOfGod: "MOTHER-OF-GOD", Christmas2: "CHR-2-SUN", Epiphany: "EPIPHANY",
    BaptismLord: "BAPTISM", PalmSun: "PALM-SUN", HolyThurs: "HOLY-THU", GoodFri: "GOOD-FRI", EasterVigil: "EASTER-VIGIL", Easter: "EASTER-SUN",
    Ascension: "ASCENSION", Pentecost: "PENTECOST", Trinity: "TRINITY", CorpusChristi: "CORPUS-CHRISTI", SacredHeart: "SACRED-HEART", ChristKing: "CHRIST-KING",
    AshWednesday: "ASH-WED", ThursdayAfterAshWednesday: "ASH-THU", FridayAfterAshWednesday: "ASH-FRI", SaturdayAfterAshWednesday: "ASH-SAT",
    MonHolyWeek: "HOLY-MON", TueHolyWeek: "HOLY-TUE", WedHolyWeek: "HOLY-WED",
  };
  if (fixed[name]) return fixed[name];
  if ((m = name.match(/^AdventWeekday(\d)(\w+day)$/))) return `ADV-${m[1]}-${DOW[m[2]]}`;
  if ((m = name.match(/^AdventWeekdayDec(\d+)$/))) return `ADV-DEC${m[1]}`;
  if ((m = name.match(/^LentWeekday(\d)(\w+day)$/))) return `LENT-${m[1]}-${DOW[m[2]]}`;
  if ((m = name.match(/^(\w{3})OctaveEaster$/))) return `EASTER-OCT-${m[1].toUpperCase()}`;
  if ((m = name.match(/^EasterWeekday(\d)(\w+day)$/))) return `EASTER-${m[1]}-${DOW[m[2]]}`;
  if ((m = name.match(/^ChristmasWeekday(Dec|Jan)(\d+)$/))) return `CHR-${m[1].toUpperCase()}${m[2]}`;
  if ((m = name.match(/^DayAfterEpiphany(\w+day)$/))) return `EPI-${DOW[m[1]]}`;
  if ((m = name.match(/^OrdWeekday(\d+)(\w+day)$/))) return `OT-${pad(m[1])}-${DOW[m[2]]}`;
  return null;
}
function litcalReadings(o: Record<string, string>): LectionaryReading[] {
  if (o.day && typeof o.day === "object") o = o.day as unknown as Record<string, string>; // Christmas: Mass during the Day
  const out: LectionaryReading[] = [];
  const add = (slot: LectionaryReading["slot"], label: string, v?: string) => { if (v) { const r = reading(slot, label, v); if (r) out.push(r); } };
  if (o.third_reading) return []; // Easter Vigil: ambo has it
  add("first", "First Reading", o.first_reading);
  add("psalm", "Responsorial Psalm", o.responsorial_psalm);
  add("second", "Second Reading", o.second_reading);
  add("gospel", "Gospel", o.gospel);
  return out.some((r) => r.slot === "gospel") && out.some((r) => r.slot === "first") ? out : [];
}
const files: [string, string][] = [
  ["dominicale_et_festivum_A.json", "A"], ["feriale_tempus_adventus.json", ""], ["feriale_tempus_nativitatis.json", ""],
  ["feriale_tempus_quadragesimae.json", ""], ["feriale_tempus_paschatis.json", ""], ["feriale_per_annum_I.json", "I"], ["feriale_per_annum_II.json", "II"],
];
// cycle actually used by the calendar for a key ("" when the readings do not change by year)
const cycleKind = new Map<string, "sunday" | "weekday" | "none">();
for (let d = "2025-11-30"; d < "2033-01-01"; d = shiftDate(d, 1)) {
  for (const k of [liturgicalDay(d, "us-test"), liturgicalDay(d, "general")]) {
    cycleKind.set(k.key, k.cycle === "" ? "none" : /^[ABC]$/.test(k.cycle) ? "sunday" : "weekday");
    const t = k.temporalKey; if (!cycleKind.has(t)) cycleKind.set(t, t.startsWith("OT-") && !t.endsWith("-SUN") ? "weekday" : "none");
  }
}
let filled = 0;
for (const [f, cyc] of files) {
  const data = JSON.parse(fs.readFileSync(path.join(SRC, "litcal", f), "utf8"));
  for (const [name, o] of Object.entries<Record<string, string>>(data)) {
    const key = litcalKey(name); if (!key) continue;
    const kind = cycleKind.get(key); if (!kind) continue;
    const cycle = kind === "none" ? "" : cyc;
    if (kind !== "none" && !cycle) continue;
    const k = `${key}|${cycle}`;
    const accl = typeof o.gospel_acclamation === "string" ? o.gospel_acclamation : "";
    if (keys[k]) { if (accl && !keys[k].acclamation) keys[k].acclamation = accl; continue; }
    const readings = litcalReadings({ ...o }); if (!readings.length) continue;
    keys[k] = { title: "", readings, from: `litcal ${f}`, acclamation: accl || undefined }; filled++;
  }
}

let weakAdded = 0;
for (const w of weak) {
  const kind = cycleKind.get(w.key) ?? "none";
  const cycle = kind === "weekday" ? w.cycleOf.weekdayCycle : kind === "sunday" ? w.cycleOf.sundayCycle : "";
  const k = `${w.key}|${cycle}`;
  if (!keys[k]) { keys[k] = { title: "", readings: w.readings, from: `ambo ${w.date} (memorial day)` }; weakAdded++; }
}


const ACCL = path.join(SRC, "acclamations.json");
if (fs.existsSync(ACCL)) {
  const extra = JSON.parse(fs.readFileSync(ACCL, "utf8")) as Record<string, string>;
  for (const [k, v] of Object.entries(extra)) {
    if (k.startsWith("_") || !v) continue;
    if (!keys[k]) continue;
    if (!keys[k].acclamation) keys[k].acclamation = v;
  }
}
function withAlleluia(readings: LectionaryReading[], citation?: string): LectionaryReading[] {
  if (!citation || readings.some((r) => r.slot === "alleluia")) return readings;
  const r = reading("alleluia", "Gospel Acclamation", citation);
  if (!r) return readings;
  const i = readings.findIndex((x) => x.slot === "gospel");
  return i >= 0 ? [...readings.slice(0, i), r, ...readings.slice(i)] : [...readings, r];
}
for (const [k, row] of Object.entries(keys)) {
  if (row.acclamation) row.readings = withAlleluia(row.readings, row.acclamation);
}
for (const [date, row] of Object.entries(dates)) {
  const d = liturgicalDay(date, "us-test");
  const tryKeys = [`${d.key}|${d.cycle}`, `${d.key}|${d.sundayCycle}`, `${d.temporalKey}|${d.weekdayCycle}`, `${d.temporalKey}|`];
  const accl = tryKeys.map((k) => keys[k]?.acclamation).find(Boolean) ?? row.acclamation;
  if (accl) row.readings = withAlleluia(row.readings, accl);
}

const errors = problems.filter((p) => !p.startsWith("note:"));
for (const p of problems) console.log(p);
if (errors.length) { console.error(`${errors.length} problems`); process.exit(1); }
const out = {
  meta: {
    code: "olm-citations", name: "Lectionary for Mass (citations)", translation: "dra",
    license: "Citations: MIT (ambo) and Apache-2.0 (LitCal). Reading text: Douay-Rheims (public domain).",
    attribution: "Reading citations from the ambo liturgical calendars (MIT) and LitCal (Apache-2.0); text from the Douay-Rheims Bible (public domain).",
    years: AMBO_FILES.map((f) => +f.slice(-9, -5)),
  },
  dates: Object.entries(dates).map(([date, r]) => ({ date, celebration: r.celebration, title: r.title, readings: r.readings })),
  keys: Object.entries(keys).map(([k, r]) => { const [key, cycle] = k.split("|"); return { key, cycle, title: r.title, readings: r.readings }; }),
};
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`dates ${out.dates.length}, keys ${out.keys.length} (litcal filled ${filled}, weekday keys from memorial days ${weakAdded}) → ${path.relative(process.cwd(), OUT)} ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`);

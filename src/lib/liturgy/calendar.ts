/**
 * Roman (Ordinary Form) liturgical calendar for any year, following the General Norms for the Liturgical
 * Year and the Calendar (GNLY) and its table of precedence. Pure functions, no database.
 *
 * Calendars:
 *  - "nigeria" (default): the General Roman Calendar with the Epiphany, the Ascension and Corpus Christi
 *    on Sundays, plus Nigerian proper days (see sanctoral.ts, `nigeria: true`).
 *  - "general": the General Roman Calendar as printed (Epiphany 6 January, Ascension and Corpus Christi on Thursday).
 *  - "us-test": Sunday transfers without Nigerian propers (used to check against published US data).
 */
import { SANCTORAL, type SanctoralDef } from "./sanctoral";

export type CalendarId = "nigeria" | "general" | "us-test";
export interface CalendarOptions { epiphanyOnSunday: boolean; ascensionOnSunday: boolean; corpusChristiOnSunday: boolean; nigeria: boolean }
export const CALENDARS: Record<CalendarId, CalendarOptions & { name: string }> = {
  nigeria: { name: "Nigeria", epiphanyOnSunday: true, ascensionOnSunday: true, corpusChristiOnSunday: true, nigeria: true },
  general: { name: "General Roman Calendar", epiphanyOnSunday: false, ascensionOnSunday: false, corpusChristiOnSunday: false, nigeria: false },
  "us-test": { name: "Sunday transfers, no national propers", epiphanyOnSunday: true, ascensionOnSunday: true, corpusChristiOnSunday: true, nigeria: false },
};
export function calendarId(): CalendarId {
  const v = (process.env.LITURGY_CALENDAR ?? "nigeria").toLowerCase();
  return v in CALENDARS ? (v as CalendarId) : "nigeria";
}

export type Season = "advent" | "christmas" | "ordinary-time" | "lent" | "paschal-triduum" | "easter";
export type Rank = "solemnity" | "feast" | "memorial" | "optional-memorial" | "sunday" | "weekday";
export const SEASON_NAMES: Record<Season, string> = {
  advent: "Advent", christmas: "Christmas Time", "ordinary-time": "Ordinary Time", lent: "Lent", "paschal-triduum": "Paschal Triduum", easter: "Easter Time",
};
export const RANK_NAMES: Record<Rank, string> = {
  solemnity: "Solemnity", feast: "Feast", memorial: "Memorial", "optional-memorial": "Optional memorial", sunday: "Sunday", weekday: "Weekday",
};

export interface Celebration { title: string; rank: Rank; color: string; key: string; /** lower wins (GNLY table) */ precedence: number; cycle: boolean; proper?: boolean }
export interface LiturgicalDay {
  date: string; weekday: number;
  season: Season; seasonName: string; week: number | null;
  title: string; rank: Rank; rankName: string; color: string;
  /** Lectionary key of the celebration whose readings are used, e.g. "OT-05-SUN", "S-0815". */
  key: string;
  /** Lectionary key of the day in the Proper of Time (the weekday readings), e.g. "OT-05-WED". */
  temporalKey: string;
  /** "A" | "B" | "C" when the key's readings change with the Sunday cycle, "I" | "II" for Ordinary Time weekdays, "" otherwise. */
  cycle: string;
  sundayCycle: "A" | "B" | "C"; weekdayCycle: "I" | "II";
  optional: { title: string; color: string }[];
  notes: string[];
}

// ---------------------------------------------------------------------------------------------- dates
const DAY = 86400000;
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const add = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
const diff = (a: Date, b: Date) => Math.round((a.getTime() - b.getTime()) / DAY);
export const iso = (d: Date) => d.toISOString().slice(0, 10);
export function parseIso(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m) return null;
  const d = utc(+m[1], +m[2], +m[3]); return iso(d) === s ? d : null;
}
const sundayOnOrBefore = (d: Date) => add(d, -d.getUTCDay());
const sundayAfter = (d: Date) => add(d, 7 - d.getUTCDay());

export function easter(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(y, month, day);
}
export function adventStart(y: number): Date { const xmas = utc(y, 12, 25); return add(xmas, -(xmas.getUTCDay() || 7) - 21); }
export function epiphany(y: number, o: CalendarOptions): Date { return o.epiphanyOnSunday ? sundayOnOrBefore(utc(y, 1, 8)) : utc(y, 1, 6); }
export function baptism(y: number, o: CalendarOptions): Date {
  const e = epiphany(y, o);
  if (o.epiphanyOnSunday && e.getUTCDate() >= 7) return add(e, 1);
  return sundayAfter(e.getUTCDay() === 0 ? e : utc(y, 1, 6));
}

const ORD = ["", "First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth", "Eleventh", "Twelfth", "Thirteenth", "Fourteenth", "Fifteenth", "Sixteenth", "Seventeenth", "Eighteenth", "Nineteenth", "Twentieth"];
export function ordinal(n: number) {
  if (n <= 20) return ORD[n];
  const tens = Math.floor(n / 10), unit = n % 10, T = ["", "", "Twenty", "Thirty"][tens];
  if (!unit) return tens === 2 ? "Twentieth" : "Thirtieth";
  return `${T}-${ORD[unit].toLowerCase()}`;
}
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DOW = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const pad = (n: number) => String(n).padStart(2, "0");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Dates of the moveable days of a civil year. */
export function yearInfo(y: number, o: CalendarOptions) {
  const E = easter(y);
  return {
    easter: E, ashWednesday: add(E, -46), palmSunday: add(E, -7), pentecost: add(E, 49),
    ascension: o.ascensionOnSunday ? add(E, 42) : add(E, 39), trinity: add(E, 56),
    corpusChristi: o.corpusChristiOnSunday ? add(E, 63) : add(E, 60), sacredHeart: add(E, 68), immaculateHeart: add(E, 69),
    advent: adventStart(y), christTheKing: add(adventStart(y), -7), epiphany: epiphany(y, o), baptism: baptism(y, o),
  };
}

// ---------------------------------------------------------------------------------------- Proper of Time
interface Temporal { season: Season; week: number | null; c: Celebration }

function temporal(d: Date, o: CalendarOptions): Temporal {
  const y = d.getUTCFullYear(), dow = d.getUTCDay();
  const Y = yearInfo(y, o);
  const cel = (title: string, rank: Rank, color: string, key: string, precedence: number, cycle = false): Celebration => ({ title, rank, color, key, precedence, cycle });
  const md = (d.getUTCMonth() + 1) * 100 + d.getUTCDate();

  // Christmas (end of the civil year)
  if (md >= 1225) {
    const xmas = utc(y, 12, 25);
    const holyFamily = xmas.getUTCDay() === 0 ? utc(y, 12, 30) : sundayAfter(xmas);
    if (md === 1225) return { season: "christmas", week: null, c: cel("The Nativity of the Lord (Christmas)", "solemnity", "white", "CHRISTMAS", 2) };
    if (diff(d, holyFamily) === 0) return { season: "christmas", week: null, c: cel("The Holy Family of Jesus, Mary and Joseph", "feast", "white", "HOLY-FAMILY", 5, true) };
    const n = md - 1225 + 1; // 2..7
    const names = ["", "", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh"];
    return { season: "christmas", week: null, c: cel(`${names[n]} Day in the Octave of Christmas`, "weekday", "white", `CHR-DEC${md - 1200}`, 9) };
  }
  // Advent
  if (d >= Y.advent) {
    const week = Math.floor(diff(d, Y.advent) / 7) + 1;
    const color = dow === 0 && week === 3 ? "rose" : "violet";
    if (dow === 0) return { season: "advent", week, c: cel(`${ordinal(week)} Sunday of Advent`, "sunday", color, `ADV-${week}-SUN`, 2, true) };
    if (md >= 1217) return { season: "advent", week, c: cel(`Advent Weekday (December ${md - 1200})`, "weekday", "violet", `ADV-DEC${md - 1200}`, 9) };
    return { season: "advent", week, c: cel(`${DAYS[dow]} of the ${ordinal(week)} Week of Advent`, "weekday", "violet", `ADV-${week}-${DOW[dow]}`, 13) };
  }
  // Christmas (start of the civil year)
  if (d <= Y.baptism) {
    if (md === 101) return { season: "christmas", week: null, c: cel("The Blessed Virgin Mary, the Mother of God", "solemnity", "white", "MOTHER-OF-GOD", 3) };
    if (diff(d, Y.epiphany) === 0) return { season: "christmas", week: null, c: cel("The Epiphany of the Lord", "solemnity", "white", "EPIPHANY", 2) };
    if (diff(d, Y.baptism) === 0) return { season: "christmas", week: null, c: cel("The Baptism of the Lord", "feast", "white", "BAPTISM", 5, true) };
    if (d < Y.epiphany) {
      if (dow === 0) return { season: "christmas", week: null, c: cel("Second Sunday of Christmas", "sunday", "white", "CHR-2-SUN", 6) };
      return { season: "christmas", week: null, c: cel(`${DAYS[dow]} of Christmas Time`, "weekday", "white", `CHR-JAN${d.getUTCDate()}`, 13) };
    }
    return { season: "christmas", week: null, c: cel(`${DAYS[dow]} after the Epiphany of the Lord`, "weekday", "white", `EPI-${DOW[dow]}`, 13) };
  }
  // Lent and Holy Week
  if (d >= Y.ashWednesday && d < Y.easter) {
    const back = diff(Y.easter, d);
    if (back === 3) return { season: "paschal-triduum", week: null, c: cel("Thursday of the Lord’s Supper", "weekday", "white", "HOLY-THU", 1) };
    if (back === 2) return { season: "paschal-triduum", week: null, c: cel("Good Friday of the Lord’s Passion", "weekday", "red", "GOOD-FRI", 1) };
    if (back === 1) return { season: "paschal-triduum", week: null, c: cel("Holy Saturday", "weekday", "white", "EASTER-VIGIL", 1) };
    const lent1 = add(Y.easter, -42);
    if (d < lent1) {
      const t = diff(d, Y.ashWednesday);
      const title = t === 0 ? "Ash Wednesday" : `${DAYS[dow]} after Ash Wednesday`;
      return { season: "lent", week: 0, c: cel(title, "weekday", "violet", t === 0 ? "ASH-WED" : `ASH-${DOW[dow]}`, t === 0 ? 2 : 9) };
    }
    const week = Math.floor(diff(d, lent1) / 7) + 1;
    if (week === 6) {
      if (dow === 0) return { season: "lent", week, c: cel("Palm Sunday of the Lord’s Passion", "sunday", "red", "PALM-SUN", 2, true) };
      return { season: "lent", week, c: cel(`${DAYS[dow]} of Holy Week`, "weekday", "violet", `HOLY-${DOW[dow]}`, 2) };
    }
    if (dow === 0) return { season: "lent", week, c: cel(`${ordinal(week)} Sunday of Lent`, "sunday", week === 4 ? "rose" : "violet", `LENT-${week}-SUN`, 2, true) };
    return { season: "lent", week, c: cel(`${DAYS[dow]} of the ${ordinal(week)} Week of Lent`, "weekday", "violet", `LENT-${week}-${DOW[dow]}`, 9) };
  }
  // Easter Time
  if (d >= Y.easter && d <= Y.pentecost) {
    const week = Math.floor(diff(d, Y.easter) / 7) + 1;
    if (diff(d, Y.pentecost) === 0) return { season: "easter", week, c: cel("Pentecost Sunday", "solemnity", "red", "PENTECOST", 2, true) };
    if (diff(d, Y.ascension) === 0) return { season: "easter", week, c: cel("The Ascension of the Lord", "solemnity", "white", "ASCENSION", 2, true) };
    if (week === 1) {
      if (dow === 0) return { season: "easter", week, c: cel("Easter Sunday of the Lord’s Resurrection", "solemnity", "white", "EASTER-SUN", 1) };
      return { season: "easter", week, c: cel(`${DAYS[dow]} within the Octave of Easter`, "solemnity", "white", `EASTER-OCT-${DOW[dow]}`, 2) };
    }
    if (dow === 0) return { season: "easter", week, c: cel(week === 2 ? "Second Sunday of Easter (Divine Mercy)" : `${ordinal(week)} Sunday of Easter`, "sunday", "white", `EASTER-${week}-SUN`, 2, true) };
    return { season: "easter", week, c: cel(`${DAYS[dow]} of the ${ordinal(week)} Week of Easter`, "weekday", "white", `EASTER-${week}-${DOW[dow]}`, 13) };
  }
  // Ordinary Time
  let week: number;
  if (d < Y.ashWednesday) week = Math.floor(diff(sundayOnOrBefore(d), sundayOnOrBefore(Y.baptism)) / 7) + 1;
  else week = 35 - Math.floor(diff(Y.advent, sundayOnOrBefore(d)) / 7);
  if (d > Y.pentecost) {
    if (diff(d, Y.trinity) === 0) return { season: "ordinary-time", week, c: cel("The Most Holy Trinity", "solemnity", "white", "TRINITY", 3, true) };
    if (diff(d, Y.corpusChristi) === 0) return { season: "ordinary-time", week, c: cel("The Most Holy Body and Blood of Christ", "solemnity", "white", "CORPUS-CHRISTI", 3, true) };
    if (diff(d, Y.sacredHeart) === 0) return { season: "ordinary-time", week, c: cel("The Most Sacred Heart of Jesus", "solemnity", "white", "SACRED-HEART", 3, true) };
    if (diff(d, Y.christTheKing) === 0) return { season: "ordinary-time", week: 34, c: cel("Our Lord Jesus Christ, King of the Universe", "solemnity", "white", "CHRIST-KING", 3, true) };
  }
  if (dow === 0) {
    const title = week === 3 ? "Third Sunday in Ordinary Time, or Sunday of the Word of God" : `${ordinal(week)} Sunday in Ordinary Time`;
    return { season: "ordinary-time", week, c: cel(title, "sunday", "green", `OT-${pad(week)}-SUN`, 6, true) };
  }
  return { season: "ordinary-time", week, c: { ...cel(`${DAYS[dow]} of the ${ordinal(week)} Week in Ordinary Time`, "weekday", "green", `OT-${pad(week)}-${DOW[dow]}`, 13), cycle: true } };
}

// --------------------------------------------------------------------------------------------- Saints
const sanctoralRank = (s: SanctoralDef): { rank: Rank; precedence: number } => {
  if (s.rank === "solemnity") return { rank: "solemnity", precedence: s.nigeria ? 4 : 3 };
  if (s.rank === "feast") return { rank: "feast", precedence: s.lord ? 5 : s.nigeria ? 8 : 7 };
  if (s.rank === "memorial") return { rank: "memorial", precedence: s.nigeria ? 11 : 10 };
  return { rank: "optional-memorial", precedence: 12 };
};
const sanctoralFor = (o: CalendarOptions) => SANCTORAL.filter((s) => !s.nigeria || o.nigeria);
const sKey = (md: string) => `S-${md.replace("-", "")}`;

/** Where impeded solemnities go in a given year: Map iso-date -> sanctoral entries moved there. */
function transfers(y: number, o: CalendarOptions): Map<string, SanctoralDef[]> {
  const out = new Map<string, SanctoralDef[]>();
  const Y = yearInfo(y, o);
  const put = (d: Date, s: SanctoralDef) => { const k = iso(d); out.set(k, [...(out.get(k) ?? []), s]); };
  for (const s of sanctoralFor(o).filter((x) => x.rank === "solemnity")) {
    const [m, dd] = s.md.split("-").map(Number);
    let d = utc(y, m, dd);
    const t0 = temporal(d, o);
    if (t0.c.precedence > 2 && !(s.md === "06-24" && diff(d, Y.sacredHeart) === 0)) continue; // not impeded
    if (s.md === "06-24") { put(add(d, -1), s); continue; }
    // Holy Week / Easter octave: Annunciation goes to the Monday after the Second Sunday of Easter;
    // St Joseph to the Saturday before Palm Sunday (2008 CDW notification). Otherwise the next free day.
    if (d >= Y.palmSunday && d <= add(Y.easter, 7)) {
      if (s.md === "03-19") { put(add(Y.palmSunday, -1), s); continue; }
      put(add(Y.easter, 8), s); continue;
    }
    do d = add(d, 1); while (temporal(d, o).c.precedence <= 2);
    put(d, s);
  }
  return out;
}
const transferCache = new Map<string, Map<string, SanctoralDef[]>>();

// -------------------------------------------------------------------------------------------- the day
export function liturgicalDay(dateIso: string, cal: CalendarId = calendarId()): LiturgicalDay {
  const d = parseIso(dateIso); if (!d) throw new Error(`Bad date ${dateIso}`);
  const o = CALENDARS[cal];
  const y = d.getUTCFullYear(), dow = d.getUTCDay();
  const t = temporal(d, o);
  const tKey = `${y}:${cal}`;
  if (!transferCache.has(tKey)) transferCache.set(tKey, transfers(y, o));
  const moved = transferCache.get(tKey)!;
  const md = iso(d).slice(5);
  const Y = yearInfo(y, o);
  const notes: string[] = [];

  // Candidates: fixed-date saints (solemnities that were transferred away are skipped), transferred-in solemnities,
  // and the moveable memorials.
  const cands: (Celebration & { optionalOnly?: boolean })[] = [];
  for (const s of sanctoralFor(o)) {
    if (s.md !== md) continue;
    if (s.rank === "solemnity" && [...moved.values()].some((list) => list.includes(s))) continue;
    const r = sanctoralRank(s);
    cands.push({ title: s.title, rank: r.rank, color: s.color, key: sKey(s.md), precedence: r.precedence, cycle: false });
  }
  for (const s of moved.get(iso(d)) ?? []) {
    const r = sanctoralRank(s);
    cands.push({ title: s.title, rank: r.rank, color: s.color, key: sKey(s.md), precedence: r.precedence, cycle: false });
    notes.push(`${s.title} is moved to this day this year (its date, ${MONTHS[+s.md.slice(0, 2) - 1]} ${+s.md.slice(3)}, is taken by a higher celebration).`);
  }
  if (diff(d, add(Y.pentecost, 1)) === 0) cands.push({ title: "The Blessed Virgin Mary, Mother of the Church", rank: "memorial", color: "white", key: "MARY-MOTHER-CHURCH", precedence: 10, cycle: false });
  if (diff(d, Y.immaculateHeart) === 0) cands.push({ title: "The Immaculate Heart of the Blessed Virgin Mary", rank: "memorial", color: "white", key: "IMMACULATE-HEART", precedence: 10, cycle: false });

  // Memorials become optional commemorations in Lent, 17-24 December and the Christmas octave.
  const privileged = t.season === "lent" || t.season === "paschal-triduum" || t.c.key.startsWith("ADV-DEC") || t.c.key.startsWith("CHR-DEC") || t.c.key === "HOLY-FAMILY";
  for (const c of cands) if (c.rank === "memorial" && privileged) { c.rank = "optional-memorial"; c.precedence = 12; }
  // Two obligatory memorials on one day: both become optional (except Mary, Mother of the Church, which wins).
  const mems = cands.filter((c) => c.rank === "memorial");
  if (mems.length > 1 && !mems.some((m) => m.key === "MARY-MOTHER-CHURCH")) for (const c of mems) { c.rank = "optional-memorial"; c.precedence = 12; }
  if (mems.length > 1 && mems.some((m) => m.key === "MARY-MOTHER-CHURCH")) for (const c of mems) if (c.key !== "MARY-MOTHER-CHURCH") { c.rank = "optional-memorial"; c.precedence = 12; }

  // Precedence. Optional memorials never replace the day; feasts of saints don't replace Sundays.
  let win: Celebration = t.c;
  for (const c of cands) {
    if (c.rank === "optional-memorial") continue;
    if (c.precedence < win.precedence) win = c;
  }
  const optional = win.rank === "weekday" && t.c.precedence > 2 ? cands.filter((c) => c.rank === "optional-memorial").map((c) => ({ title: c.title, color: c.color })) : [];
  if (win.key === "S-1102" && dow === 0) notes.push("All Souls takes the place of the Sunday.");
  if (o.ascensionOnSunday && win.key === "ASCENSION") notes.push("In Nigeria the Ascension is kept on the Seventh Sunday of Easter.");
  if (o.epiphanyOnSunday && win.key === "EPIPHANY") notes.push("In Nigeria the Epiphany is kept on the Sunday between 2 and 8 January.");
  if (o.corpusChristiOnSunday && win.key === "CORPUS-CHRISTI") notes.push("In Nigeria Corpus Christi is kept on the Sunday after Trinity Sunday.");

  const advent = adventStart(y);
  const litYear = d >= advent ? y + 1 : y;
  const sundayCycle = (["C", "A", "B"] as const)[litYear % 3];
  const weekdayCycle = litYear % 2 ? "I" : "II";
  const cycle = !win.cycle ? "" : win.rank === "weekday" ? weekdayCycle : sundayCycle;
  const color = win === t.c ? t.c.color : win.color;
  return {
    date: iso(d), weekday: dow, season: t.season, seasonName: SEASON_NAMES[t.season], week: t.week,
    title: win.title, rank: win.rank, rankName: RANK_NAMES[win.rank], color, key: win.key, temporalKey: t.c.key,
    cycle, sundayCycle, weekdayCycle, optional, notes,
  };
}

/** Days of a month (for a small calendar view). */
export function monthDays(y: number, m: number, cal: CalendarId = calendarId()): LiturgicalDay[] {
  const out: LiturgicalDay[] = [];
  for (let d = utc(y, m, 1); d.getUTCMonth() === m - 1; d = add(d, 1)) out.push(liturgicalDay(iso(d), cal));
  return out;
}

export function lagosToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
export function shiftDate(dateIso: string, days: number) { return iso(add(parseIso(dateIso)!, days)); }
export function prettyDate(dateIso: string) {
  const d = parseIso(dateIso)!; return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

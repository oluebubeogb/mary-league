/**
 * The 73-book Catholic canon in the order of modern Catholic Bibles (NABRE / RSV-CE / Jerusalem),
 * with modern names first and the Douay-Rheims names as aliases. Codes are the standard USFM/Paratext
 * book codes, so another translation can be loaded against the same books later.
 */
export type Testament = "OT" | "NT";
export type Section = "Pentateuch" | "Historical" | "Wisdom" | "Prophets" | "Gospels" | "Acts" | "Letters" | "Revelation";

export interface BookDef {
  code: string; name: string; short: string; douay: string; testament: Testament; section: Section;
  /** Deuterocanonical book (or a book with deuterocanonical parts: Esther and Daniel). */
  deutero?: "book" | "parts";
  /** Extra spellings people type, lower-cased without dots. The Douay name is added automatically. */
  aliases?: string[];
  /** Slug used in URLs: /bible/<slug>/<chapter>. */
  slug: string;
}

const B = (code: string, name: string, short: string, douay: string, testament: Testament, section: Section, aliases: string[] = [], deutero?: BookDef["deutero"]): BookDef =>
  ({ code, name, short, douay, testament, section, aliases, deutero, slug: name.toLowerCase().replace(/ of /g, "-of-").replace(/\s+/g, "-") });

export const BOOKS: BookDef[] = [
  B("GEN", "Genesis", "Gen", "Genesis", "OT", "Pentateuch", ["gn", "ge"]),
  B("EXO", "Exodus", "Exod", "Exodus", "OT", "Pentateuch", ["ex", "exo"]),
  B("LEV", "Leviticus", "Lev", "Leviticus", "OT", "Pentateuch", ["lv", "le"]),
  B("NUM", "Numbers", "Num", "Numbers", "OT", "Pentateuch", ["nm", "nb", "nu"]),
  B("DEU", "Deuteronomy", "Deut", "Deuteronomy", "OT", "Pentateuch", ["dt", "de"]),
  B("JOS", "Joshua", "Josh", "Josue", "OT", "Historical", ["jos", "jsh"]),
  B("JDG", "Judges", "Judg", "Judges", "OT", "Historical", ["jgs", "jdg", "jg"]),
  B("RUT", "Ruth", "Ruth", "Ruth", "OT", "Historical", ["ru", "rt"]),
  B("1SA", "1 Samuel", "1 Sam", "1 Kings", "OT", "Historical", ["1 sm", "1 sa", "i samuel", "1 kingdoms"]),
  B("2SA", "2 Samuel", "2 Sam", "2 Kings", "OT", "Historical", ["2 sm", "2 sa", "ii samuel", "2 kingdoms"]),
  B("1KI", "1 Kings", "1 Kgs", "3 Kings", "OT", "Historical", ["1 kgs", "1 ki", "i kings", "3 kingdoms", "3 kgs"]),
  B("2KI", "2 Kings", "2 Kgs", "4 Kings", "OT", "Historical", ["2 kgs", "2 ki", "ii kings", "4 kingdoms", "4 kgs"]),
  B("1CH", "1 Chronicles", "1 Chr", "1 Paralipomenon", "OT", "Historical", ["1 chr", "1 chron", "1 par"]),
  B("2CH", "2 Chronicles", "2 Chr", "2 Paralipomenon", "OT", "Historical", ["2 chr", "2 chron", "2 par"]),
  B("EZR", "Ezra", "Ezra", "1 Esdras", "OT", "Historical", ["ezr", "1 esd"]),
  B("NEH", "Nehemiah", "Neh", "2 Esdras", "OT", "Historical", ["ne", "nehemias", "2 esd"]),
  B("TOB", "Tobit", "Tob", "Tobias", "OT", "Historical", ["tb", "tobit"], "book"),
  B("JDT", "Judith", "Jdt", "Judith", "OT", "Historical", ["jdt", "jth"], "book"),
  B("EST", "Esther", "Esth", "Esther", "OT", "Historical", ["est", "es"], "parts"),
  B("1MA", "1 Maccabees", "1 Macc", "1 Machabees", "OT", "Historical", ["1 mc", "1 mac", "1 macc", "1 mach"], "book"),
  B("2MA", "2 Maccabees", "2 Macc", "2 Machabees", "OT", "Historical", ["2 mc", "2 mac", "2 macc", "2 mach"], "book"),
  B("JOB", "Job", "Job", "Job", "OT", "Wisdom", ["jb"]),
  B("PSA", "Psalms", "Ps", "Psalms", "OT", "Wisdom", ["ps", "pss", "psalm", "psa"]),
  B("PRO", "Proverbs", "Prov", "Proverbs", "OT", "Wisdom", ["prv", "pr", "prov"]),
  B("ECC", "Ecclesiastes", "Eccl", "Ecclesiastes", "OT", "Wisdom", ["eccl", "ecc", "qoheleth", "qoh"]),
  B("SNG", "Song of Songs", "Song", "Canticle of Canticles", "OT", "Wisdom", ["sg", "song", "song of solomon", "canticles", "cant", "sos"]),
  B("WIS", "Wisdom", "Wis", "Wisdom", "OT", "Wisdom", ["ws", "wis", "wisdom of solomon"], "book"),
  B("SIR", "Sirach", "Sir", "Ecclesiasticus", "OT", "Wisdom", ["sir", "ecclus", "ben sira"], "book"),
  B("ISA", "Isaiah", "Isa", "Isaias", "OT", "Prophets", ["is", "isa"]),
  B("JER", "Jeremiah", "Jer", "Jeremias", "OT", "Prophets", ["jer", "jr"]),
  B("LAM", "Lamentations", "Lam", "Lamentations", "OT", "Prophets", ["lam", "la"]),
  B("BAR", "Baruch", "Bar", "Baruch", "OT", "Prophets", ["bar", "ba"], "book"),
  B("EZK", "Ezekiel", "Ezek", "Ezechiel", "OT", "Prophets", ["ez", "ezek", "eze"]),
  B("DAN", "Daniel", "Dan", "Daniel", "OT", "Prophets", ["dn", "dan", "da"], "parts"),
  B("HOS", "Hosea", "Hos", "Osee", "OT", "Prophets", ["hos", "ho"]),
  B("JOL", "Joel", "Joel", "Joel", "OT", "Prophets", ["jl", "joe"]),
  B("AMO", "Amos", "Amos", "Amos", "OT", "Prophets", ["am"]),
  B("OBA", "Obadiah", "Obad", "Abdias", "OT", "Prophets", ["ob", "obad"]),
  B("JON", "Jonah", "Jonah", "Jonas", "OT", "Prophets", ["jon", "jnh"]),
  B("MIC", "Micah", "Mic", "Micheas", "OT", "Prophets", ["mi", "mic"]),
  B("NAM", "Nahum", "Nah", "Nahum", "OT", "Prophets", ["na", "nah"]),
  B("HAB", "Habakkuk", "Hab", "Habacuc", "OT", "Prophets", ["hb", "hab"]),
  B("ZEP", "Zephaniah", "Zeph", "Sophonias", "OT", "Prophets", ["zep", "zeph"]),
  B("HAG", "Haggai", "Hag", "Aggeus", "OT", "Prophets", ["hg", "hag"]),
  B("ZEC", "Zechariah", "Zech", "Zacharias", "OT", "Prophets", ["zec", "zech"]),
  B("MAL", "Malachi", "Mal", "Malachias", "OT", "Prophets", ["mal", "ml"]),
  B("MAT", "Matthew", "Matt", "Matthew", "NT", "Gospels", ["mt", "mat", "matt"]),
  B("MRK", "Mark", "Mark", "Mark", "NT", "Gospels", ["mk", "mar", "mrk"]),
  B("LUK", "Luke", "Luke", "Luke", "NT", "Gospels", ["lk", "luk"]),
  B("JHN", "John", "John", "John", "NT", "Gospels", ["jn", "jhn", "joh"]),
  B("ACT", "Acts", "Acts", "Acts of the Apostles", "NT", "Acts", ["acts", "ac", "act"]),
  B("ROM", "Romans", "Rom", "Romans", "NT", "Letters", ["rom", "rm", "ro"]),
  B("1CO", "1 Corinthians", "1 Cor", "1 Corinthians", "NT", "Letters", ["1 cor", "1 co"]),
  B("2CO", "2 Corinthians", "2 Cor", "2 Corinthians", "NT", "Letters", ["2 cor", "2 co"]),
  B("GAL", "Galatians", "Gal", "Galatians", "NT", "Letters", ["gal", "ga"]),
  B("EPH", "Ephesians", "Eph", "Ephesians", "NT", "Letters", ["eph", "ep"]),
  B("PHP", "Philippians", "Phil", "Philippians", "NT", "Letters", ["phil", "php", "phiippians"]),
  B("COL", "Colossians", "Col", "Colossians", "NT", "Letters", ["col"]),
  B("1TH", "1 Thessalonians", "1 Thess", "1 Thessalonians", "NT", "Letters", ["1 thes", "1 thess", "1 th"]),
  B("2TH", "2 Thessalonians", "2 Thess", "2 Thessalonians", "NT", "Letters", ["2 thes", "2 thess", "2 th"]),
  B("1TI", "1 Timothy", "1 Tim", "1 Timothy", "NT", "Letters", ["1 tm", "1 tim", "1 ti"]),
  B("2TI", "2 Timothy", "2 Tim", "2 Timothy", "NT", "Letters", ["2 tm", "2 tim", "2 ti"]),
  B("TIT", "Titus", "Titus", "Titus", "NT", "Letters", ["ti", "tit"]),
  B("PHM", "Philemon", "Phlm", "Philemon", "NT", "Letters", ["phlm", "phm", "philem"]),
  B("HEB", "Hebrews", "Heb", "Hebrews", "NT", "Letters", ["heb"]),
  B("JAS", "James", "Jas", "James", "NT", "Letters", ["jas", "jm"]),
  B("1PE", "1 Peter", "1 Pet", "1 Peter", "NT", "Letters", ["1 pt", "1 pet", "1 pe"]),
  B("2PE", "2 Peter", "2 Pet", "2 Peter", "NT", "Letters", ["2 pt", "2 pet", "2 pe"]),
  B("1JN", "1 John", "1 John", "1 John", "NT", "Letters", ["1 jn", "1 jo", "1 joh"]),
  B("2JN", "2 John", "2 John", "2 John", "NT", "Letters", ["2 jn", "2 jo", "2 joh"]),
  B("3JN", "3 John", "3 John", "3 John", "NT", "Letters", ["3 jn", "3 jo", "3 joh"]),
  B("JUD", "Jude", "Jude", "Jude", "NT", "Letters", ["jude", "jud", "jd"]),
  B("REV", "Revelation", "Rev", "Apocalypse", "NT", "Revelation", ["rv", "rev", "apoc", "revelations", "apocalypse"]),
];

export const BOOK_BY_CODE = new Map(BOOKS.map((b) => [b.code, b]));
export const BOOK_BY_SLUG = new Map(BOOKS.map((b) => [b.slug, b]));
export const BOOK_POSITION = new Map(BOOKS.map((b, i) => [b.code, i + 1]));
export const DEUTEROCANONICAL = BOOKS.filter((b) => b.deutero === "book").map((b) => b.code);

export const normName = (s: string) => s.toLowerCase().replace(/\./g, "").replace(/^(i{1,3})\s+/, (m, r: string) => `${r.length} `)
  .replace(/^(first|second|third)\s+/, (m, w: string) => `${{ first: 1, second: 2, third: 3 }[w as "first"]} `)
  .replace(/^(\d)(?=[a-z])/, "$1 ").replace(/\s+/g, " ").trim();

/**
 * Name lookup. Modern names win over Douay names where they clash: "1 Kings" is the modern 1 Kings
 * (Douay 3 Kings); the Douay "1 Kings" (= 1 Samuel) is reached as "1 Samuel" or "1 Kingdoms".
 */
const LOOKUP = (() => {
  const m = new Map<string, BookDef>();
  const add = (k: string, b: BookDef) => { const n = normName(k); if (!m.has(n)) m.set(n, b); };
  for (const b of BOOKS) { add(b.name, b); add(b.short, b); add(b.code, b); add(b.slug.replace(/-/g, " "), b); }
  for (const b of BOOKS) for (const a of b.aliases ?? []) add(a, b);
  for (const b of BOOKS) add(b.douay, b); // Douay names last, so they never override a modern name
  add("psalm", BOOK_BY_CODE.get("PSA")!); add("song of songs", BOOK_BY_CODE.get("SNG")!);
  return m;
})();

export function findBook(name: string): BookDef | null {
  return LOOKUP.get(normName(name)) ?? null;
}

/** Psalm number in the Greek/Vulgate (Douay) numbering, shown as an alias: Psalm 23 (22). */
export function vulgatePsalm(n: number): string {
  if (n <= 8 || n >= 148) return String(n);
  if (n === 9 || n === 10) return "9";
  if (n <= 113) return String(n - 1);
  if (n === 114 || n === 115) return "113";
  if (n === 116) return "114–115";
  if (n <= 146) return String(n - 1);
  return "146–147"; // 147
}

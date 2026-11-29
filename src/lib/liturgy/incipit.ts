import type { BookDef } from "@/lib/bible/books";
import { BOOK_BY_CODE } from "@/lib/bible/books";

/** The short title used in "A reading from …". */
const FROM: Record<string, string> = {
  GEN: "the Book of Genesis", EXO: "the Book of Exodus", LEV: "the Book of Leviticus",
  NUM: "the Book of Numbers", DEU: "the Book of Deuteronomy",
  JOS: "the Book of Joshua", JDG: "the Book of Judges", RUT: "the Book of Ruth",
  "1SA": "the first Book of Samuel", "2SA": "the second Book of Samuel",
  "1KI": "the first Book of Kings", "2KI": "the second Book of Kings",
  "1CH": "the first Book of Chronicles", "2CH": "the second Book of Chronicles",
  EZR: "the Book of Ezra", NEH: "the Book of Nehemiah",
  TOB: "the Book of Tobit", JDT: "the Book of Judith", EST: "the Book of Esther",
  "1MA": "the first Book of Maccabees", "2MA": "the second Book of Maccabees",
  JOB: "the Book of Job", PSA: "the Book of Psalms", PRO: "the Book of Proverbs",
  ECC: "the Book of Ecclesiastes", SNG: "the Song of Songs",
  WIS: "the Book of Wisdom", SIR: "the Book of Sirach",
  ISA: "the Book of the Prophet Isaiah", JER: "the Book of the Prophet Jeremiah",
  LAM: "the Book of Lamentations", BAR: "the Book of Baruch",
  EZK: "the Book of the Prophet Ezekiel", DAN: "the Book of the Prophet Daniel",
  HOS: "the Book of the Prophet Hosea", JOL: "the Book of the Prophet Joel",
  AMO: "the Book of the Prophet Amos", OBA: "the Book of the Prophet Obadiah",
  JON: "the Book of the Prophet Jonah", MIC: "the Book of the Prophet Micah",
  NAM: "the Book of the Prophet Nahum", HAB: "the Book of the Prophet Habakkuk",
  ZEP: "the Book of the Prophet Zephaniah", HAG: "the Book of the Prophet Haggai",
  ZEC: "the Book of the Prophet Zechariah", MAL: "the Book of the Prophet Malachi",
  MAT: "the holy Gospel according to Matthew", MRK: "the holy Gospel according to Mark",
  LUK: "the holy Gospel according to Luke", JHN: "the holy Gospel according to John",
  ACT: "the Acts of the Apostles",
  ROM: "the Letter of Saint Paul to the Romans",
  "1CO": "the first Letter of Saint Paul to the Corinthians",
  "2CO": "the second Letter of Saint Paul to the Corinthians",
  GAL: "the Letter of Saint Paul to the Galatians",
  EPH: "the Letter of Saint Paul to the Ephesians",
  PHP: "the Letter of Saint Paul to the Philippians",
  COL: "the Letter of Saint Paul to the Colossians",
  "1TH": "the first Letter of Saint Paul to the Thessalonians",
  "2TH": "the second Letter of Saint Paul to the Thessalonians",
  "1TI": "the first Letter of Saint Paul to Timothy",
  "2TI": "the second Letter of Saint Paul to Timothy",
  TIT: "the Letter of Saint Paul to Titus",
  PHM: "the Letter of Saint Paul to Philemon",
  HEB: "the Letter to the Hebrews",
  JAS: "the Letter of Saint James",
  "1PE": "the first Letter of Saint Peter", "2PE": "the second Letter of Saint Peter",
  "1JN": "the first Letter of Saint John", "2JN": "the second Letter of Saint John",
  "3JN": "the third Letter of Saint John",
  JUD: "the Letter of Saint Jude",
  REV: "the Book of Revelation",
};

export function fromPhrase(book: BookDef | string): string {
  const code = typeof book === "string" ? book : book.code;
  if (FROM[code]) return FROM[code];
  const b = typeof book === "string" ? BOOK_BY_CODE.get(book) : book;
  return b ? `the Book of ${b.name}` : "Holy Scripture";
}

/** "A reading from the Book of the Prophet Isaiah." */
export function incipit(book: BookDef | string | null | undefined, slot?: string): string {
  if (!book) return slot === "gospel" ? "A reading from the holy Gospel." : "A reading from Holy Scripture.";
  return `A reading from ${fromPhrase(book)}.`;
}

export const WORD_OF_THE_LORD = "The word of the Lord.";
export const THANKS_BE_TO_GOD = "Thanks be to God.";
export const LORD_BE_WITH_YOU = "The Lord be with you.";
export const AND_WITH_YOUR_SPIRIT = "And with your spirit.";
export const GLORY_TO_YOU = "Glory to you, O Lord.";
export const GOSPEL_OF_THE_LORD = "The Gospel of the Lord.";
export const PRAISE_TO_YOU = "Praise to you, Lord Jesus Christ.";
export const ALLELUIA_R = "Alleluia, alleluia.";
export const LENTEN_ACCLAMATION = "Praise to you, Lord Jesus Christ, King of endless glory!";

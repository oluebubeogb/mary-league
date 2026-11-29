import { parseReference } from "@/lib/bible/reference";

/**
 * Responsorial-psalm refrain verses (modern Catholic numbering).
 * The printed wording at Mass follows a licensed lectionary; we take the Douay-Rheims of the
 * traditional refrain verse (or, if unknown, a verse of the psalm itself) and say so.
 *
 * Keys: psalm/canticle number, or a normalised citation for special cases.
 */
const PSALM_REFRAIN: Record<number, string> = {
  1: "Ps 1:2", 4: "Ps 4:7", 13: "Ps 13:6", 15: "Ps 15:1", 16: "Ps 16:5",
  18: "Ps 18:2", 19: "Ps 19:9", 22: "Ps 22:2", 23: "Ps 23:1", 24: "Ps 24:7",
  25: "Ps 25:1", 27: "Ps 27:1", 29: "Ps 29:11", 30: "Ps 30:2", 33: "Ps 33:22",
  34: "Ps 34:9", 40: "Ps 40:9", 45: "Ps 45:11", 47: "Ps 47:6", 51: "Ps 51:3",
  54: "Ps 54:6", 63: "Ps 63:2", 65: "Ps 65:11", 66: "Ps 66:1", 67: "Ps 67:2",
  69: "Ps 69:14", 72: "Ps 72:11", 78: "Ps 78:24", 80: "Ps 80:8", 85: "Ps 85:8",
  86: "Ps 86:5", 89: "Ps 89:2", 90: "Ps 90:14", 92: "Ps 92:2", 95: "Ps 95:8",
  96: "Ps 96:1", 98: "Ps 98:3", 100: "Ps 100:3", 103: "Ps 103:8", 104: "Ps 104:30",
  107: "Ps 107:1", 112: "Ps 112:4", 116: "Ps 116:13", 118: "Ps 118:24", 119: "Ps 119:105",
  122: "Ps 122:1", 123: "Ps 123:3", 126: "Ps 126:3", 128: "Ps 128:1", 130: "Ps 130:7",
  137: "Ps 137:1", 138: "Ps 138:1", 139: "Ps 139:14", 145: "Ps 145:8", 146: "Ps 146:2",
  147: "Ps 147:12", 149: "Ps 149:1",
};

/** Overrides when the customary refrain is not the psalm's usual verse (or is a canticle). */
const SPECIAL: Record<string, string> = {
  "isa 12:2-3,4,5-6": "Isa 12:2",
  "luke 1:46-48,49-50,53-54": "Luke 1:47",
  "dan 3:52,53,54,55,56": "Dan 3:52",
  "ps 118:1-2,16-17,22-23": "Ps 118:24",
  "ps 118:2-4,13-15,22-24": "Ps 118:24",
  "ps 118:1,8-9,21-23,26,28,29": "Ps 118:24",
  "ps 24:1bc-2,3-4ab,5-6": "Ps 24:7",
  "ps 146:6-7,8-9,9-10": "Ps 146:2",
  "ps 146:7,8-9,9-10": "Ps 146:2",
  "ps 80:2-3,15-16,18-19": "Ps 80:8",
  "ps 80:9,12,13-14,15-16,19-20": "Ps 80:8",
  "ps 22:8-9,17-18,19-20,23-24": "Ps 22:2",
  "ps 22:26-27,28,30,31-32": "Ps 22:26",
  "ps 104:1,24,29-30,31,34": "Ps 104:30",
  "ps 47:2-3,6-7,8-9": "Ps 47:6",
  "ps 67:2-3,5,6,8": "Ps 67:2",
  "ps 34:2-3,4-5,6-7,8-9": "Ps 34:9",
  "ps 34:2-3,16-17,18-19,20-21": "Ps 34:9",
  "ps 23:1-3a,3b-4,5,6": "Ps 23:1",
  "ps 23:1-3a,3b4,5,6": "Ps 23:1",
  "ps 23:1-3,3-4,5,6": "Ps 23:1",
  "ps 72:1-2,7-8,10-11,12-13": "Ps 72:11",
  "ps 72:1-2,10,12-13": "Ps 72:11",
  "ps 98:1,2-3,3-4,5-6": "Ps 98:3",
  "ps 128:1-2,3,4-5": "Ps 128:1",
};

export function normCitation(s: string): string {
  return s.toLowerCase()
    .replace(/^\s*cf\.?\s+/i, "")
    .replace(/\s+/g, " ")
    .replace(/\s*and\s*/g, ", ")
    .replace(/\s*,\s*/g, ",")
    .replace(/\s*;\s*/g, ";")
    .replace(/\s*\.\s*$/, "")
    .replace(/psalm/g, "ps")
    .trim();
}

export type ResponsePick = { citation: string; derived: boolean };

/**
 * Choose a refrain citation for a responsorial psalm (or canticle).
 * `derived` is true when we had no customary refrain verse and used a verse of the reading itself.
 */
export function responseFor(psalmCitation: string): ResponsePick | null {
  const n = normCitation(psalmCitation);
  if (SPECIAL[n]) return { citation: SPECIAL[n], derived: false };
  const ref = parseReference(psalmCitation);
  if (!ref) return null;
  if (ref.book.code === "PSA") {
    const ch = ref.segments[0]?.c1;
    if (ch && PSALM_REFRAIN[ch]) return { citation: PSALM_REFRAIN[ch], derived: false };
  }
  if (ref.book.code === "ISA" && ref.segments[0]?.c1 === 12) return { citation: "Isa 12:2", derived: false };
  if (ref.book.code === "LUK" && ref.segments[0]?.c1 === 1) return { citation: "Luke 1:47", derived: false };
  if (ref.book.code === "DAN" && ref.segments[0]?.c1 === 3) return { citation: "Dan 3:52", derived: false };
  const s = ref.segments[0];
  if (!s) return null;
  return { citation: `${ref.book.short} ${s.c1}:${s.v1}`, derived: true };
}

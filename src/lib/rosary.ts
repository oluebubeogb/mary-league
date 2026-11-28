/** Rosary structure, shared by server, client player and tests. Pure. */
/** The four built-in languages (seeded into rosary_languages; admins can add more and dialects). */
export const LANGUAGES = [
  { code: "en", name: "English", native: "English" },
  { code: "ig", name: "Igbo", native: "Asụsụ Igbo" },
  { code: "yo", name: "Yoruba", native: "Èdè Yorùbá" },
  { code: "ha", name: "Hausa", native: "Harshen Hausa" },
] as const;
/** A language or dialect tag, e.g. "en", "ig", "ig-umuahia". */
export type Lang = string;

export const PRAYERS = [
  "sign_of_cross", "apostles_creed", "our_father", "hail_mary", "glory_be", "fatima", "hail_holy_queen", "closing_prayer",
] as const;
export type PrayerKey = (typeof PRAYERS)[number];

export const MYSTERY_SETS = ["joyful", "sorrowful", "glorious", "luminous"] as const;
export type MysterySet = (typeof MYSTERY_SETS)[number];
export const MYSTERY_SET_LABEL: Record<MysterySet, string> = { joyful: "Joyful", sorrowful: "Sorrowful", glorious: "Glorious", luminous: "Luminous" };

export const mysteryKey = (set: MysterySet, n: number) => `mystery_${set}_${n}`;
export const ALL_KEYS: string[] = [...PRAYERS, ...MYSTERY_SETS.flatMap((s) => [1, 2, 3, 4, 5].map((n) => mysteryKey(s, n)))];

/** Mon Joyful, Tue Sorrowful, Wed Glorious, Thu Luminous, Fri Sorrowful, Sat Joyful, Sun Glorious. */
export function mysteriesForDay(day: number): MysterySet {
  return (["glorious", "joyful", "sorrowful", "glorious", "luminous", "sorrowful", "joyful"] as const)[day % 7];
}

export interface Step {
  key: string;          // prayer key or mystery key
  kind: "prayer" | "mystery";
  decade: number;       // 0 = introduction, 1-5 decades, 6 = closing
  bead: number | null;  // 1-10 on a decade's Hail Marys
  label: string;
}

/** The full sequence of steps for one rosary; Hail Mary clip is reused for every bead. */
export function buildSequence(set: MysterySet): Step[] {
  const s: Step[] = [];
  const p = (key: PrayerKey, decade: number, label: string, bead: number | null = null) => s.push({ key, kind: "prayer", decade, bead, label });
  p("sign_of_cross", 0, "Sign of the Cross");
  p("apostles_creed", 0, "Apostles' Creed");
  p("our_father", 0, "Our Father");
  for (let i = 1; i <= 3; i++) p("hail_mary", 0, `Hail Mary (${i} of 3: faith, hope, charity)`, i);
  p("glory_be", 0, "Glory Be");
  for (let d = 1; d <= 5; d++) {
    s.push({ key: mysteryKey(set, d), kind: "mystery", decade: d, bead: null, label: `${MYSTERY_SET_LABEL[set]} Mystery ${d}` });
    p("our_father", d, "Our Father");
    for (let b = 1; b <= 10; b++) p("hail_mary", d, `Hail Mary ${b} of 10`, b);
    p("glory_be", d, "Glory Be");
    p("fatima", d, "O my Jesus (Fatima Prayer)");
  }
  p("hail_holy_queen", 6, "Hail, Holy Queen");
  p("closing_prayer", 6, "Closing Prayer");
  p("sign_of_cross", 6, "Sign of the Cross");
  return s;
}

export interface BundleText { key: string; title: string; text: string; meditation?: string | null; isDraft: boolean; version: number; source?: string | null }
export interface BundleAudio { key: string; m4a: string; ogg: string; source: "human" | "tts"; credit?: string | null; unitName?: string | null; language?: string }
export interface RosaryBundle {
  language: Lang; version: string; texts: Record<string, BundleText>; audio: Record<string, BundleAudio>;
  /** The unit whose recordings are preferred (null = platform default). */
  unit?: { id: string; name: string } | null;
}
export interface MenuLanguage { code: string; label: string; native: string | null; parentCode: string | null }

/** Where a step sits on the horizontal rosary strip. */
export type BeadKind = "cross" | "our_father" | "hail_mary" | "medal" | "glory";
export interface Bead { kind: BeadKind; decade: number; n: number; steps: number[] }

/**
 * The rosary as a straight strip: cross, Our Father, three Hail Marys, Glory,
 * medal, then five decades (Our Father bead, ten Hail Marys, Glory), and the medal again for the closing prayers.
 * Every step maps to exactly one bead so the strip can show prayed / current / upcoming.
 */
export function buildBeads(steps: Step[]): Bead[] {
  const beads: Bead[] = [];
  const add = (kind: BeadKind, decade: number, n: number) => { beads.push({ kind, decade, n, steps: [] }); return beads.length - 1; };
  const cross = add("cross", 0, 0);
  const of0 = add("our_father", 0, 0);
  const hm0 = [1, 2, 3].map((n) => add("hail_mary", 0, n));
  const gl0 = add("glory", 0, 0);
  add("medal", 0, 0); // the medal joins the strand to the loop
  const dec: { of: number; hm: number[]; gl: number }[] = [];
  for (let d = 1; d <= 5; d++) dec.push({ of: add("our_father", d, 0), hm: Array.from({ length: 10 }, (_, k) => add("hail_mary", d, k + 1)), gl: add("glory", d, 0) });
  const end = add("medal", 6, 0);
  steps.forEach((s, i) => {
    let b: number;
    if (s.decade === 0) b = s.key === "our_father" ? of0 : s.key === "hail_mary" ? hm0[(s.bead ?? 1) - 1] : s.key === "glory_be" ? gl0 : cross;
    else if (s.decade === 6) b = end;
    else { const d = dec[s.decade - 1]; b = s.kind === "mystery" || s.key === "our_father" ? d.of : s.key === "hail_mary" ? d.hm[(s.bead ?? 1) - 1] : d.gl; }
    beads[b].steps.push(i);
  });
  return beads;
}

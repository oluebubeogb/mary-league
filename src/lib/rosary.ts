/** Rosary structure, shared by server, client player and tests. Pure. */
export const LANGUAGES = [
  { code: "en", name: "English", native: "English" },
  { code: "ig", name: "Igbo", native: "Asụsụ Igbo" },
  { code: "yo", name: "Yoruba", native: "Èdè Yorùbá" },
  { code: "ha", name: "Hausa", native: "Harshen Hausa" },
] as const;
export type Lang = (typeof LANGUAGES)[number]["code"];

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
export interface BundleAudio { key: string; m4a: string; ogg: string; source: "human" | "tts"; credit?: string | null }
export interface RosaryBundle { language: Lang; version: string; texts: Record<string, BundleText>; audio: Record<string, BundleAudio> }

/**
 * Rosary languages and dialects. Pure helpers (no database) shared by the admin page,
 * the server actions, the player and the tests.
 *
 * A language has a short tag ("ig"). A dialect belongs to one language and gets the
 * tag "<parent>-<dialect>" ("ig-umuahia"); it is shown appended to its language:
 * "Igbo (Umuahia)". Texts and audio for a dialect fall back to its language, then English.
 */
export interface LangRow { code: string; name: string; nativeName: string | null; parentCode: string | null; aliases: string[]; enabled?: boolean; sortOrder?: number }

/** Well-known names and ISO 639-1/2/3 codes for languages likely to be added, so duplicates are caught. */
export const KNOWN_LANGUAGES: Record<string, string[]> = {
  en: ["english", "eng", "en"],
  ig: ["igbo", "ibo", "ig", "asusu igbo"],
  yo: ["yoruba", "yor", "yo", "ede yoruba"],
  ha: ["hausa", "hau", "ha", "harshen hausa"],
  fr: ["french", "fra", "fre", "francais"],
  la: ["latin", "lat", "lingua latina"],
  efi: ["efik", "efi"],
  ibb: ["ibibio", "ibb"],
  tiv: ["tiv"],
  urh: ["urhobo", "urh"],
  bin: ["edo", "bini", "bin"],
  ijc: ["ijaw", "izon", "ijo", "ijc", "ijn"],
  idu: ["idoma", "idu"],
  igl: ["igala", "igl"],
  nup: ["nupe", "nup"],
  kr: ["kanuri", "kau", "kr"],
  ff: ["fulfulde", "fulani", "fula", "ful", "ff"],
  pcm: ["pidgin", "naija", "nigerian pidgin", "pcm"],
  iso: ["isoko", "iso"],
  itsekiri: ["itsekiri", "its"],
  anaang: ["anaang", "annang", "anw"],
  ebira: ["ebira", "igbirra", "igb"],
  ogoni: ["ogoni", "khana", "ogo"],
};

/** Lower-case, strip accents and punctuation so "Yorùbá", "yoruba " and "YORUBA" all match. */
export function langKey(s: string | null | undefined): string {
  return (s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[ọ]/g, "o").replace(/[ẹ]/g, "e").replace(/[ṣ]/g, "s")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ")
    .replace(/^(the )?(language|lang)\s+/, "").replace(/\s+(language|lang)$/, "");
}

export function slugTag(s: string): string {
  return langKey(s).replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "").slice(0, 24).replace(/-+$/, "");
}

/** Every name a language is known by (its own fields, aliases and the built-in list for its code). */
export function namesOf(l: LangRow): Set<string> {
  const out = new Set<string>([langKey(l.code), langKey(l.name), langKey(l.nativeName), ...l.aliases.map(langKey)]);
  for (const k of KNOWN_LANGUAGES[l.code] ?? []) out.add(langKey(k));
  out.delete("");
  return out;
}

/** If what the admin typed is already a language here, return it (only top-level languages count). */
export function findDuplicateLanguage(input: { name: string; nativeName?: string | null; code?: string | null }, existing: LangRow[]): LangRow | null {
  const typed = [input.name, input.nativeName, input.code].map(langKey).filter(Boolean);
  // Also expand through the built-in list: typing "ibo" should find "ig" even if "ibo" isn't stored.
  const expanded = new Set(typed);
  for (const [code, names] of Object.entries(KNOWN_LANGUAGES)) if (names.some((n) => typed.includes(langKey(n)))) { expanded.add(code); names.forEach((n) => expanded.add(langKey(n))); }
  for (const l of existing.filter((x) => !x.parentCode)) {
    const names = namesOf(l);
    for (const t of expanded) if (names.has(t)) return l;
  }
  return null;
}

/** Suggest a tag for a new language: known ISO code if we recognise the name, else a slug. */
export function suggestLanguageCode(name: string): string {
  const k = langKey(name);
  for (const [code, names] of Object.entries(KNOWN_LANGUAGES)) if (names.map(langKey).includes(k)) return code;
  return slugTag(name);
}

export function dialectTag(parentCode: string, dialectName: string): string {
  return `${parentCode}-${slugTag(dialectName)}`;
}

/** "Igbo (Umuahia)" for a dialect, "Igbo" for a language. */
export function displayName(l: Pick<LangRow, "code" | "name" | "parentCode">, all: Pick<LangRow, "code" | "name">[]): string {
  if (!l.parentCode) return l.name;
  const p = all.find((x) => x.code === l.parentCode);
  return p ? `${p.name} (${l.name})` : l.name;
}

/** Where to look for texts/audio: the dialect, its language, then English (texts only). */
export function languageChain(code: string, all: Pick<LangRow, "code" | "parentCode">[]): string[] {
  const out = [code];
  const me = all.find((l) => l.code === code);
  if (me?.parentCode) out.push(me.parentCode);
  return out;
}

export function validateTag(tag: string): string | null {
  if (!/^[a-z]{2,8}(-[a-z0-9]{2,24})?$/.test(tag)) return "Use a short tag like \"efi\" or \"ig-umuahia\" (lowercase letters, one dash for a dialect).";
  return null;
}

/** Order for menus: each language followed by its dialects. */
export function sortForMenu<T extends LangRow>(all: T[]): T[] {
  const top = all.filter((l) => !l.parentCode).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name));
  const out: T[] = [];
  for (const t of top) { out.push(t); out.push(...all.filter((d) => d.parentCode === t.code).sort((a, b) => a.name.localeCompare(b.name))); }
  // Orphans (parent removed) go last.
  for (const l of all) if (!out.includes(l)) out.push(l);
  return out;
}

/** Keyword and pattern checks that run before any AI screening. Pure functions. */
export const DEFAULT_BLOCKED = [
  "fuck", "shit", "bitch", "bastard", "slut", "whore", "porn", "nude", "nudes", "sex chat",
  "send pics", "whatsapp me", "dm me", "inbox me", "sugar daddy", "hookup", "idiot", "stupid", "ashawo", "olodo",
];
export const DEFAULT_WELLBEING = [
  "suicide", "suicidal", "kill myself", "hurt myself", "harm myself", "end my life", "want to die", "no reason to live", "tired of living", "self harm", "cut myself", "abuse", "abused",
  "raped", "rape", "molest", "beat me", "hurt me", "touching me", "depressed", "hopeless", "pregnant", "run away",
];

export interface CheckResult { blocked: string[]; wellbeing: string[]; contact: boolean }

const PHONE = /(\+?234|0)[789][01]\d{8}|\d{3}[\s-]?\d{3}[\s-]?\d{4}/;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/;

function hits(text: string, words: string[]) {
  const t = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ")} `;
  return words.filter((w) => w.trim() && t.includes(` ${w.toLowerCase().trim()} `));
}

export function checkText(text: string, blocked = DEFAULT_BLOCKED, wellbeing = DEFAULT_WELLBEING): CheckResult {
  return { blocked: hits(text, blocked), wellbeing: hits(text, wellbeing), contact: PHONE.test(text) || EMAIL.test(text) };
}

export interface StatusInput { isMinor: boolean; check: CheckResult; aiAvailable: boolean; strict: boolean }
export type InitialStatus = "visible" | "checking" | "held";

/**
 * Strict moderation:
 * - under-18s, keyword hits, wellbeing words and shared contact details are held for an admin;
 * - otherwise the item waits for the AI check ("checking") when AI is on;
 * - with AI off it is visible straight away, unless strict mode holds everything.
 */
export function initialStatus({ isMinor, check, aiAvailable, strict }: StatusInput): InitialStatus {
  if (isMinor || check.blocked.length || check.contact || check.wellbeing.length) return "held";
  if (aiAvailable) return "checking";
  return strict ? "held" : "visible";
}

export function flagsFor(check: CheckResult, isMinor: boolean): string[] {
  const f: string[] = [];
  if (isMinor) f.push("under-18");
  for (const b of check.blocked) f.push(`word:${b}`);
  if (check.contact) f.push("contact-details");
  if (check.wellbeing.length) f.push("wellbeing");
  return f;
}

export const REPORTS_TO_HIDE = 3;

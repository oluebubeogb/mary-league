/**
 * Pure helpers for sign-in identifiers (username, email or phone). No database access,
 * so they are shared by server actions, client forms and tests.
 */
export type IdentifierKind = "email" | "phone" | "username";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function normalizeEmail(raw: string): string | null {
  const e = raw.trim().toLowerCase();
  if (!e) return null;
  return EMAIL_RE.test(e) && e.length <= 120 ? e : null;
}

/**
 * Normalise a phone number to +<country><number>. Nigerian local numbers (080..., 070...,
 * 81..., 234...) become +234...; anything else must already carry a + country code.
 */
export function normalizePhone(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  if (/[^\d\s()+.-]/.test(t)) return null;
  let d = t.replace(/[^\d+]/g, "");
  if (d.startsWith("00")) d = "+" + d.slice(2);
  if (d.startsWith("+")) d = "+" + d.slice(1).replace(/\+/g, "");
  else if (/^0\d{10}$/.test(d)) d = "+234" + d.slice(1);
  else if (/^234\d{10}$/.test(d)) d = "+" + d;
  else if (/^[789]\d{9}$/.test(d)) d = "+234" + d;
  else return null;
  const digits = d.slice(1);
  if (!/^\d{8,15}$/.test(digits)) return null;
  if (digits.startsWith("234") && digits.length !== 13) return null;
  return d;
}

/** Decide what the person typed in the single "username, email or phone" box. */
export function classifyIdentifier(raw: string): { kind: IdentifierKind; value: string } {
  const t = raw.trim();
  if (t.includes("@") && !t.startsWith("@")) return { kind: "email", value: t.toLowerCase() };
  const phone = /^[+\d][\d\s()+.-]{6,}$/.test(t) ? normalizePhone(t) : null;
  if (phone) return { kind: "phone", value: phone };
  return { kind: "username", value: t.replace(/^@/, "").toLowerCase() };
}

/** Comma-separated SUPER_ADMIN_USERNAME(S) list, trimmed and lower-cased. */
export function parseUsernameList(...raws: (string | undefined)[]): string[] {
  const out = new Set<string>();
  for (const raw of raws) for (const part of (raw ?? "").split(/[,;\s]+/)) {
    const u = part.trim().replace(/^@/, "").toLowerCase();
    if (u) out.add(u);
  }
  return [...out];
}

/** Suggest a valid username from a name or email (for Google sign-up). */
export function suggestUsername(seed: string): string {
  let u = seed.split("@")[0].normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9_.]+/g, ".").replace(/\.{2,}/g, ".").replace(/^[._]+|[._]+$/g, "").replace(/\d{6,}/g, "");
  u = u.replace(/gmail|yahoo|outlook|hotmail/g, "").replace(/^[._]+|[._]+$/g, "");
  if (u.length < 4) u = (u + ".mlg").replace(/^\./, "mlg.");
  return u.slice(0, 24).replace(/[._]+$/, "");
}

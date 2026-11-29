/**
 * Pure permission rules. No database access here, so they are easy to test.
 * Units carry a materialised path of ids: "/<national>/<province>/<diocese>/.../".
 */
export const LEVELS = ["national", "province", "diocese", "deanery", "parish", "station"] as const;
export type Level = (typeof LEVELS)[number];

export const LEVEL_LABEL: Record<Level, string> = {
  national: "National", province: "Province", diocese: "Diocese",
  deanery: "Deanery", parish: "Parish", station: "Station",
};

export function childLevel(level: Level): Level | null {
  const i = LEVELS.indexOf(level);
  return i >= 0 && i < LEVELS.length - 1 ? LEVELS[i + 1] : null;
}

/** Deaneries, parishes and stations can never exist without an admin. */
export function requiresAdmin(level: Level): boolean {
  return level === "deanery" || level === "parish" || level === "station";
}

/** Units members can belong to. Diocese is allowed while her parish is not listed yet. */
export function isMembershipLevel(level: Level): boolean {
  return level === "parish" || level === "station";
}

export interface UnitRef { id: string; level: Level; path: string; parentId: string | null }
export interface Actor {
  id: string;
  isSuperAdmin: boolean;
  status: "pending" | "verified" | "suspended";
  /** Paths of every unit she is an admin of. */
  adminPaths: string[];
}

export function parentPath(path: string): string | null {
  const parts = path.split("/").filter(Boolean);
  if (parts.length <= 1) return null;
  return "/" + parts.slice(0, -1).join("/") + "/";
}

export function isWithin(path: string, ancestorPath: string): boolean {
  return path.startsWith(ancestorPath);
}

function active(actor: Actor | null): actor is Actor {
  return !!actor && actor.status !== "suspended";
}

/** Admin of this unit or any unit above it. */
export function canManageUnit(actor: Actor | null, unit: Pick<UnitRef, "path">): boolean {
  if (!active(actor)) return false;
  if (actor.isSuperAdmin) return true;
  return actor.adminPaths.some((p) => isWithin(unit.path, p));
}

export function isAdminAnywhere(actor: Actor | null): boolean {
  return active(actor) && (actor.isSuperAdmin || actor.adminPaths.length > 0);
}

/**
 * Admins appoint the admins of the level directly below them. If the parent unit has no
 * admin yet, an admin higher up the same branch can fill the gap.
 */
export function canAppointAdmin(actor: Actor | null, target: UnitRef, parentAdminCount: number): boolean {
  if (!active(actor)) return false;
  if (actor.isSuperAdmin) return true;
  const pp = parentPath(target.path);
  if (!pp) return false; // only the super-admin appoints national admins
  if (actor.adminPaths.includes(pp)) return true;
  if (parentAdminCount === 0) return actor.adminPaths.some((p) => isWithin(pp, p));
  return false;
}

export function canRemoveAdmin(actor: Actor | null, target: UnitRef, parentAdminCount: number, unitAdminCount: number): { ok: boolean; reason?: string } {
  if (!canAppointAdmin(actor, target, parentAdminCount)) return { ok: false, reason: "You can't change admins for this unit." };
  if (requiresAdmin(target.level) && unitAdminCount <= 1) {
    return { ok: false, reason: "A deanery, parish or station must always have an admin. Appoint a replacement first." };
  }
  return { ok: true };
}

export function canCreateChild(actor: Actor | null, parent: UnitRef): { ok: boolean; level?: Level; reason?: string } {
  const level = childLevel(parent.level);
  if (!level) return { ok: false, reason: "Stations have no units below them." };
  if (!active(actor)) return { ok: false, reason: "Sign in first." };
  if ((level === "province" || level === "diocese") && !actor.isSuperAdmin) {
    return { ok: false, reason: "Only the national super-admin adds provinces and dioceses." };
  }
  if (!canManageUnit(actor, parent)) return { ok: false, reason: "You are not an admin here." };
  return { ok: true, level };
}

export function canContribute(user: { status: string } | null): boolean {
  return !!user && user.status === "verified";
}

export function canEditSiteSettings(actor: Actor | null): boolean {
  return active(actor) && actor.isSuperAdmin;
}

/** Year of birth only: treat anyone who could still be 17 (or unknown) as under 18. */
export function isMinor(birthYear: number | null | undefined, now = new Date()): boolean {
  if (!birthYear) return true;
  return now.getFullYear() - birthYear < 19;
}

export function ageGroup(birthYear: number | null | undefined, now = new Date()): string {
  if (!birthYear) return "unknown";
  const a = now.getFullYear() - birthYear;
  if (a < 13) return "child";
  if (a < 19) return "teen";
  if (a < 36) return "young-adult";
  return "adult";
}

export const RESERVED_SLUGS = new Set([
  "about", "history", "patron", "news", "events", "gallery", "prayers", "manage", "edit",
  "rosary", "login", "signup", "logout", "admin", "api", "account", "interests", "media",
  "offline", "privacy", "feed", "calendar", "search", "new", "groups", "bible", "readings", "lectionary", "credits", "credits", "sw.js", "manifest.webmanifest", "icons", "images", "_next",
]);

export function validateSlug(slug: string): string | null {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return "Use lowercase letters, numbers and dashes only.";
  if (slug.length < 2 || slug.length > 60) return "Slug must be 2–60 characters.";
  if (RESERVED_SLUGS.has(slug)) return `"${slug}" is reserved.`;
  return null;
}

export function slugify(s: string): string {
  return s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

export const USERNAME_MIN = 4;
export const USERNAME_MAX = 24;

/** Usernames cannot carry phone numbers or emails. At least 4 characters. */
export function validateUsername(u: string): string | null {
  if (u.length < USERNAME_MIN) return `Your username must be at least ${USERNAME_MIN} characters.`;
  if (u.length > USERNAME_MAX) return `Your username can be at most ${USERNAME_MAX} characters.`;
  if (!/^[a-z0-9_.]+$/.test(u)) return "Use lowercase letters, numbers, dot or underscore only.";
  if (/^[._]|[._]$/.test(u)) return "Your username can't start or end with a dot or underscore.";
  if (/\d{6,}/.test(u)) return "Please don't put a phone number in your username.";
  if (/@|gmail|yahoo|outlook|hotmail/.test(u)) return "Please don't put an email address in your username.";
  return null;
}

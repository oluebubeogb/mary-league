/** Pure helpers for the unit-aware navigation (used on server and client). */
export const UNIT_SECTIONS = ["about", "history", "patron", "news", "events", "gallery", "prayers", "rosary", "manage"] as const;

/** Top-level app routes that are not unit pages; the header uses the remembered unit there. */
export const NON_UNIT_ROUTES = new Set(["account", "admin", "login", "signup", "logout", "interests", "privacy", "offline", "rosary", "media", "api", "notifications", "groups", "forgot-password", "reset-password", "unsubscribe", "bible", "readings", "search", "credits"]);

export const UNIT_COOKIE = "mlg_unit";
export const SCOPE_COOKIE = "mlg_scope";
export type Scope = "below" | "this";

/** "/aba-diocese/st-michael-parish/news/123" → { base: "/aba-diocese/st-michael-parish", section: "news" }; null on non-unit routes. */
export function splitUnitPath(pathname: string): { base: string; section: string | null } | null {
  const segs = pathname.split("?")[0].split("/").filter(Boolean).map((s) => decodeURIComponent(s).toLowerCase());
  if (segs.length && NON_UNIT_ROUTES.has(segs[0])) return null;
  const i = segs.findIndex((s) => (UNIT_SECTIONS as readonly string[]).includes(s));
  const unitSegs = i < 0 ? segs : segs.slice(0, i);
  return { base: "/" + unitSegs.join("/"), section: i < 0 ? null : segs[i] };
}

export function sectionHref(base: string, section: string | null): string {
  if (!section) return base;
  return `${base === "/" ? "" : base}/${section}`;
}

/** Where to go when a unit is picked in the filter: same section on the new unit when it makes sense. */
export function hrefForPicked(pathname: string, newBase: string): string | null {
  const split = splitUnitPath(pathname);
  if (split) return sectionHref(newBase, split.section === "manage" ? null : split.section);
  if (pathname === "/rosary") return sectionHref(newBase, "rosary");
  return null; // stay on account/admin/interests pages; the choice is remembered
}

export function parseScope(v: string | null | undefined): Scope | null {
  return v === "this" || v === "below" ? v : null;
}

export interface NavUnit { id: string; name: string; shortName: string | null; level: string; avatarImage: string | null; url: string; parentId: string | null }
export interface NavInfo { path: string; base: string; unit: NavUnit; canManage: boolean; isUnitRoute: boolean; trail: { name: string; url: string; level: string }[] }

import { db, schema } from "@/db";
import { and, eq, inArray, like, sql, asc, count } from "drizzle-orm";
import { cache } from "react";
import type { Unit } from "@/db/schema";
import { RESERVED_SLUGS } from "./permissions";

export const SECTIONS = ["about", "history", "patron", "news", "events", "gallery", "prayers", "rosary", "manage"] as const;
export type Section = (typeof SECTIONS)[number];

/** Used when the database is unreachable (for example during a Docker image build). */
export const FALLBACK_ROOT: Unit = {
  id: "00000000-0000-0000-0000-000000000000",
  level: "national",
  name: "Mary League Girls Association of Nigeria",
  shortName: "Mary League Girls",
  slug: "",
  parentId: null,
  path: "/",
  depth: 0,
  patron: null,
  tagline: null,
  cathedral: null,
  coverImage: null,
  avatarImage: null,
  status: "active",
  sortOrder: 0,
  createdBy: null,
  createdAt: new Date(0),
};

export const getRoot = cache(async (): Promise<Unit> => {
  try {
    const [r] = await db.select().from(schema.units).where(eq(schema.units.level, "national")).limit(1);
    if (r) return r;
  } catch {
    return FALLBACK_ROOT;
  }
  throw new Error("No national unit. Run the seed: npm run db:seed");
});

export const getUnit = cache(async (id: string): Promise<Unit | null> => {
  const [u] = await db.select().from(schema.units).where(eq(schema.units.id, id));
  return u ?? null;
});

export function pathIds(path: string) { return path.split("/").filter(Boolean); }

/** Ancestors from national down to the unit itself (inclusive). */
export const getChain = cache(async (unit: Unit): Promise<Unit[]> => {
  const ids = pathIds(unit.path);
  const rows = await db.select().from(schema.units).where(inArray(schema.units.id, ids));
  return ids.map((id) => rows.find((r) => r.id === id)!).filter(Boolean);
});

/** URL for a unit given its chain (national..self). */
export function urlFromChain(chain: Unit[]): string {
  const self = chain[chain.length - 1];
  if (!self || self.level === "national") return "/";
  if (self.level === "province") return `/${self.slug}`;
  const di = chain.findIndex((u) => u.level === "diocese");
  if (di < 0) return `/${self.slug}`;
  return "/" + chain.slice(di).map((u) => u.slug).join("/");
}

export async function unitUrl(unit: Unit): Promise<string> {
  return urlFromChain(await getChain(unit));
}

/** Child URL when the parent URL is known (saves queries in lists). */
export function childUrl(parentUrl: string, child: Pick<Unit, "level" | "slug">) {
  if (child.level === "province" || child.level === "diocese") return `/${child.slug}`;
  return `${parentUrl === "/" ? "" : parentUrl}/${child.slug}`;
}

export async function getChildren(unitId: string) {
  return db.select().from(schema.units)
    .where(and(eq(schema.units.parentId, unitId), eq(schema.units.status, "active")))
    .orderBy(asc(schema.units.sortOrder), asc(schema.units.name));
}

export async function adminCounts(unitIds: string[]): Promise<Record<string, number>> {
  if (!unitIds.length) return {};
  const rows = await db.select({ unitId: schema.unitAdmins.unitId, n: count() }).from(schema.unitAdmins)
    .where(inArray(schema.unitAdmins.unitId, unitIds)).groupBy(schema.unitAdmins.unitId);
  return Object.fromEntries(rows.map((r) => [r.unitId, Number(r.n)]));
}

export interface Resolved {
  unit: Unit; chain: Unit[]; url: string; section: Section | null; rest: string[]; redirectTo?: string;
}

/** Resolve "/aba-diocese/aba-central-deanery/st-michael-parish/news/123" to a unit + section. */
export async function resolvePath(segments: string[]): Promise<Resolved | null> {
  const segs = segments.map((s) => decodeURIComponent(s).toLowerCase());
  const root = await getRoot();
  let unit: Unit = root;
  let i = 0;
  if (segs.length && !(SECTIONS as readonly string[]).includes(segs[0])) {
    const [top] = await db.select().from(schema.units).where(and(
      eq(schema.units.slug, segs[0]), inArray(schema.units.level, ["province", "diocese"]),
    )).limit(1);
    if (!top) return redirectLookup(segs);
    unit = top; i = 1;
  }
  for (; i < segs.length; i++) {
    const s = segs[i];
    if ((SECTIONS as readonly string[]).includes(s)) break;
    const [child] = await db.select().from(schema.units).where(and(eq(schema.units.parentId, unit.id), eq(schema.units.slug, s))).limit(1);
    if (child) { unit = child; continue; }
    // Short alias: a unique descendant with that slug, e.g. /aba-diocese/st-michael-parish
    const found = await db.select().from(schema.units).where(and(like(schema.units.path, `${unit.path}%`), eq(schema.units.slug, s))).limit(2);
    if (found.length === 1) {
      const chain = await getChain(found[0]);
      const rest = segs.slice(i + 1);
      return { unit: found[0], chain, url: urlFromChain(chain), section: null, rest, redirectTo: urlFromChain(chain) + (rest.length ? "/" + rest.join("/") : "") };
    }
    return redirectLookup(segs);
  }
  const chain = await getChain(unit);
  const section = (segs[i] as Section) ?? null;
  return { unit, chain, url: urlFromChain(chain), section, rest: segs.slice(i + 1) };
}

async function redirectLookup(segs: string[]): Promise<Resolved | null> {
  for (let n = segs.length; n > 0; n--) {
    const from = "/" + segs.slice(0, n).join("/");
    const [r] = await db.select().from(schema.slugRedirects).where(eq(schema.slugRedirects.fromPath, from));
    if (r) {
      const u = await getUnit(r.unitId);
      if (!u) return null;
      const chain = await getChain(u);
      const rest = segs.slice(n);
      return { unit: u, chain, url: urlFromChain(chain), section: null, rest, redirectTo: urlFromChain(chain) + (rest.length ? "/" + rest.join("/") : "") };
    }
  }
  return null;
}

export function isReserved(slug: string) { return RESERVED_SLUGS.has(slug); }

/** All descendants (inclusive) of a unit: ids. */
export async function subtreeIds(unit: Pick<Unit, "path">): Promise<string[]> {
  const rows = await db.select({ id: schema.units.id }).from(schema.units).where(like(schema.units.path, `${unit.path}%`));
  return rows.map((r) => r.id);
}

export async function dioceseOf(unit: Unit): Promise<Unit | null> {
  const chain = await getChain(unit);
  return chain.find((u) => u.level === "diocese") ?? null;
}

export async function searchUnits(q: string, levels?: string[], limit = 20) {
  const conds = [sql`${schema.units.name} ILIKE ${"%" + q + "%"}`];
  if (levels?.length) conds.push(inArray(schema.units.level, levels as Unit["level"][]));
  return db.select().from(schema.units).where(and(...conds)).orderBy(asc(schema.units.name)).limit(limit);
}

export async function buildUrls(unitsList: Unit[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const u of unitsList) out[u.id] = await unitUrl(u);
  return out;
}

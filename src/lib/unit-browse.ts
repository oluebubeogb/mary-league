import { db, schema } from "@/db";
import { and, asc, eq, sql, inArray } from "drizzle-orm";
import type { Unit } from "@/db/schema";
import { childUrl, getChain, getRoot, getUnit, urlFromChain } from "@/lib/units";

export interface BrowseItem { id: string; name: string; shortName: string | null; level: string; avatarImage: string | null; url: string; childCount: number; hint?: string | null }

async function childCounts(ids: string[]) {
  if (!ids.length) return {} as Record<string, number>;
  const rows = await db.select({ p: schema.units.parentId, n: sql<number>`count(*)::int` }).from(schema.units)
    .where(and(inArray(schema.units.parentId, ids), eq(schema.units.status, "active"))).groupBy(schema.units.parentId);
  return Object.fromEntries(rows.map((r) => [r.p!, Number(r.n)]));
}

/** One level of the unit tree for the header filter (provinces under the country, dioceses under a province…). */
export async function browse(parentId: string | null) {
  const parent: Unit | null = parentId ? await getUnit(parentId) : await getRoot();
  if (!parent) return null;
  const chain = await getChain(parent);
  const purl = urlFromChain(chain);
  const kids = await db.select().from(schema.units).where(and(eq(schema.units.parentId, parent.id), eq(schema.units.status, "active")))
    .orderBy(asc(schema.units.sortOrder), asc(schema.units.name));
  const counts = await childCounts(kids.map((k) => k.id));
  return {
    parent: { id: parent.id, name: parent.level === "national" ? "All of Nigeria" : parent.name, shortName: parent.shortName, level: parent.level, avatarImage: parent.avatarImage, url: purl, parentId: parent.parentId, childCount: kids.length },
    items: kids.map((k): BrowseItem => ({ id: k.id, name: k.name, shortName: k.shortName, level: k.level, avatarImage: k.avatarImage, url: childUrl(purl, k), childCount: counts[k.id] ?? 0 })),
  };
}

/** Autosuggest across provinces, dioceses, deaneries, parishes and stations. */
export async function searchAll(q: string, limit = 12): Promise<BrowseItem[]> {
  const term = q.trim().replace(/[%_]/g, "").slice(0, 60);
  if (term.length < 2) return [];
  const rows = await db.select().from(schema.units).where(and(
    eq(schema.units.status, "active"),
    sql`(${schema.units.name} ILIKE ${"%" + term + "%"} OR ${schema.units.shortName} ILIKE ${"%" + term + "%"} OR ${schema.units.slug} ILIKE ${"%" + term.toLowerCase().replace(/\s+/g, "-") + "%"})`,
    sql`${schema.units.level} <> 'national'`,
  )).orderBy(
    // Whole-word matches first ("Aba" → Diocese of Aba before Calabar), then bigger units, then A–Z.
    sql`CASE WHEN ${schema.units.name} ILIKE ${term + "%"} OR ${schema.units.shortName} ILIKE ${term + "%"} THEN 0 WHEN ${schema.units.name} ~* ${"\\m" + term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} THEN 1 ELSE 2 END`,
    asc(schema.units.depth), asc(schema.units.name)).limit(limit);
  const counts = await childCounts(rows.map((r) => r.id));
  const out: BrowseItem[] = [];
  for (const r of rows) {
    const chain = await getChain(r);
    const parent = chain[chain.length - 2];
    out.push({ id: r.id, name: r.name, shortName: r.shortName, level: r.level, avatarImage: r.avatarImage, url: urlFromChain(chain), childCount: counts[r.id] ?? 0, hint: parent && parent.level !== "national" ? parent.shortName ?? parent.name : null });
  }
  return out;
}

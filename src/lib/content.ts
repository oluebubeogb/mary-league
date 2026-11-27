import { db, schema } from "@/db";
import { and, asc, desc, eq, gte, inArray, like, lte, or, sql, gt, ne } from "drizzle-orm";
import type { Unit } from "@/db/schema";
import { pathIds, urlFromChain, getChain } from "./units";

const ancestorIds = (u: Unit) => pathIds(u.path).filter((id) => id !== u.id);

export async function newsForUnit(unit: Unit, opts: { includeBelow?: boolean; limit?: number; drafts?: boolean; interestId?: string } = {}) {
  const anc = ancestorIds(unit);
  const scope = or(
    eq(schema.posts.unitId, unit.id),
    anc.length ? and(inArray(schema.posts.unitId, anc), eq(schema.posts.cascadeDown, true)) : undefined,
    opts.includeBelow ? like(schema.units.path, `${unit.path}%`) : undefined,
  );
  const conds = [scope];
  if (!opts.drafts) conds.push(eq(schema.posts.status, "published"));
  if (opts.interestId) conds.push(eq(schema.posts.interestId, opts.interestId));
  return db.select({ post: schema.posts, unit: schema.units }).from(schema.posts)
    .innerJoin(schema.units, eq(schema.units.id, schema.posts.unitId))
    .where(and(...conds)).orderBy(desc(schema.posts.publishedAt)).limit(opts.limit ?? 30);
}

export async function eventsForUnit(unit: Unit, opts: { from?: Date; to?: Date; includeBelow?: boolean; limit?: number; interestId?: string } = {}) {
  const anc = ancestorIds(unit);
  const scope = or(
    eq(schema.events.unitId, unit.id),
    anc.length ? and(inArray(schema.events.unitId, anc), eq(schema.events.cascadeDown, true)) : undefined,
    opts.includeBelow ? like(schema.units.path, `${unit.path}%`) : undefined,
  );
  const conds = [scope];
  // An event overlaps the window if it ends after `from` and starts before `to`.
  if (opts.from) conds.push(or(gte(schema.events.startsAt, opts.from), gte(schema.events.endsAt, opts.from)));
  if (opts.to) conds.push(lte(schema.events.startsAt, opts.to));
  if (opts.interestId) conds.push(eq(schema.events.interestId, opts.interestId));
  return db.select({ event: schema.events, unit: schema.units }).from(schema.events)
    .innerJoin(schema.units, eq(schema.units.id, schema.events.unitId))
    .where(and(...conds)).orderBy(asc(schema.events.startsAt)).limit(opts.limit ?? 200);
}

export async function albumsForUnit(unit: Unit, opts: { includeBelow?: boolean; limit?: number } = {}) {
  const scope = opts.includeBelow ? like(schema.units.path, `${unit.path}%`) : eq(schema.albums.unitId, unit.id);
  const rows = await db.select({ album: schema.albums, unit: schema.units }).from(schema.albums)
    .innerJoin(schema.units, eq(schema.units.id, schema.albums.unitId)).where(scope).orderBy(desc(schema.albums.createdAt)).limit(opts.limit ?? 48);
  const ids = rows.map((r) => r.album.id);
  const photos = ids.length ? await db.select().from(schema.photos).where(and(inArray(schema.photos.albumId, ids), eq(schema.photos.status, "published"))).orderBy(asc(schema.photos.sortOrder), asc(schema.photos.createdAt)) : [];
  return rows.map((r) => {
    const ps = photos.filter((p) => p.albumId === r.album.id);
    return { ...r, count: ps.length, cover: ps.find((p) => p.id === r.album.coverPhotoId) ?? ps[0] ?? null };
  });
}

/** Requests are shown on pages between their scope (parish/diocese/national) and the unit they came from. */
export async function prayersForUnit(unit: Unit, limit = 50) {
  const anc = pathIds(unit.path);
  return db.select({ p: schema.prayerRequests, unit: schema.units, author: { displayName: schema.users.displayName } }).from(schema.prayerRequests)
    .innerJoin(schema.units, eq(schema.units.id, schema.prayerRequests.unitId))
    .innerJoin(schema.users, eq(schema.users.id, schema.prayerRequests.authorId))
    .where(and(
      eq(schema.prayerRequests.status, "visible"), gt(schema.prayerRequests.expiresAt, new Date()),
      like(schema.units.path, `${unit.path}%`), inArray(schema.prayerRequests.scopeUnitId, anc),
    )).orderBy(desc(schema.prayerRequests.createdAt)).limit(limit);
}

export async function commentsFor(targetType: string, targetId: string, viewerId: string | null) {
  return db.select({ c: schema.comments, author: { displayName: schema.users.displayName } }).from(schema.comments)
    .innerJoin(schema.users, eq(schema.users.id, schema.comments.authorId))
    .where(and(eq(schema.comments.targetType, targetType), eq(schema.comments.targetId, targetId),
      viewerId ? or(eq(schema.comments.status, "visible"), and(eq(schema.comments.authorId, viewerId), ne(schema.comments.status, "removed"))) : eq(schema.comments.status, "visible")))
    .orderBy(asc(schema.comments.createdAt)).limit(200);
}

export async function carersFor(unitId: string) {
  return db.select().from(schema.carers).where(eq(schema.carers.unitId, unitId)).orderBy(asc(schema.carers.role));
}

export async function urlsForUnits(us: Unit[]) {
  const out: Record<string, string> = {};
  for (const u of us) if (!out[u.id]) out[u.id] = urlFromChain(await getChain(u));
  return out;
}

export function sectionUrl(base: string, section: string) { return `${base === "/" ? "" : base}/${section}`; }

export async function interestsList(all = false) {
  return db.select().from(schema.interests).where(all ? sql`true` : eq(schema.interests.enabled, true)).orderBy(asc(schema.interests.sortOrder));
}

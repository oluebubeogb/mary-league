import { db, schema } from "@/db";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { pathIds } from "./units";
import { superAdminUsernames } from "./auth";

interface Note { kind: string; title: string; body?: string; link?: string }

/** Notify the unit's admins (or the nearest level above that has admins); optionally its linked chaplain/matron. */
export async function notifyUnit(unitId: string, note: Note, opts: { includeCarers?: boolean } = {}) {
  const [unit] = await db.select().from(schema.units).where(eq(schema.units.id, unitId));
  if (!unit) return;
  const ids = pathIds(unit.path).reverse();
  let recipients: string[] = [];
  for (const id of ids) {
    const rows = await db.select({ userId: schema.unitAdmins.userId }).from(schema.unitAdmins).where(eq(schema.unitAdmins.unitId, id));
    if (rows.length) { recipients = rows.map((r) => r.userId); break; }
  }
  if (opts.includeCarers) {
    const cs = await db.select({ userId: schema.carers.linkedUserId }).from(schema.carers)
      .where(and(eq(schema.carers.unitId, unitId), isNotNull(schema.carers.linkedUserId)));
    recipients.push(...cs.map((c) => c.userId!).filter(Boolean));
  }
  if (!recipients.length) recipients = await superAdminIds();
  await notifyUsers([...new Set(recipients)], note);
}

export async function superAdminIds() {
  const rows = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.isSuperAdmin, true));
  return rows.map((r) => r.id);
}

/** User ids whose username is on the live SUPER_ADMIN_USERNAME(S) list (case-insensitive). */
export async function envSuperAdminIds() {
  const names = superAdminUsernames();
  if (!names.length) return [];
  const rows = await db.select({ id: schema.users.id, username: schema.users.username }).from(schema.users);
  const want = new Set(names);
  return rows.filter((r) => want.has(r.username.trim().toLowerCase())).map((r) => r.id);
}

export async function notifyUsers(userIds: string[], note: Note) {
  if (!userIds.length) return;
  await db.insert(schema.notifications).values(userIds.map((userId) => ({ userId, ...note })));
}

export async function notifyAdminsOf(unitIds: string[], note: Note) {
  if (!unitIds.length) return;
  const rows = await db.select({ userId: schema.unitAdmins.userId }).from(schema.unitAdmins).where(inArray(schema.unitAdmins.unitId, unitIds));
  await notifyUsers([...new Set(rows.map((r) => r.userId))], note);
}

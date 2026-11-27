import { db, schema } from "@/db";
import { eq, inArray } from "drizzle-orm";
import { resolveApprover, type ChainNode, type Routing } from "./approval";
import { pathIds } from "./units";
import { notifyAdminsOf } from "./notify";
import { getUnit } from "./units";
import { isMembershipLevel } from "./permissions";

export async function chainFor(unitPath: string): Promise<ChainNode[]> {
  const ids = pathIds(unitPath).reverse();
  const rows = await db.select({ id: schema.units.id, level: schema.units.level }).from(schema.units).where(inArray(schema.units.id, ids));
  const admins = await db.select({ unitId: schema.unitAdmins.unitId }).from(schema.unitAdmins).where(inArray(schema.unitAdmins.unitId, ids));
  return ids.map((id) => ({ unitId: id, level: rows.find((r) => r.id === id)!.level, adminCount: admins.filter((a) => a.unitId === id).length }));
}

export async function routeMembership(membershipId: string, notify = true): Promise<Routing | null> {
  const [row] = await db.select({ m: schema.memberships, path: schema.units.path }).from(schema.memberships)
    .innerJoin(schema.units, eq(schema.units.id, schema.memberships.unitId)).where(eq(schema.memberships.id, membershipId));
  if (!row) return null;
  const r = resolveApprover(await chainFor(row.path), row.m.createdAt);
  await db.update(schema.memberships).set({ approverUnitId: r.unitId }).where(eq(schema.memberships.id, membershipId));
  if (notify) await notifyAdminsOf([r.unitId], { kind: "approval", title: "A new member is waiting for approval", link: "/admin/approvals" });
  return r;
}

/** Join a parish/station, or a diocese with a typed parish name when hers isn't listed yet. */
export async function createMembership(userId: string, unitId: string, dioceseId: string, parishName: string, primary: boolean) {
  let target = unitId ? await getUnit(unitId) : null;
  if (target && !isMembershipLevel(target.level)) target = null;
  let requested: string | null = null;
  if (!target && dioceseId && parishName) {
    const d = await getUnit(dioceseId);
    if (d && d.level === "diocese") { target = d; requested = parishName; }
  }
  if (!target) return null;
  const [m] = await db.insert(schema.memberships).values({ userId, unitId: target.id, isPrimary: primary, requestedParishName: requested }).onConflictDoNothing().returning();
  if (m) await routeMembership(m.id);
  return m ?? null;
}


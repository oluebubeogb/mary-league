import { db, schema } from "@/db";
import { and, eq } from "drizzle-orm";
import type { Unit } from "@/db/schema";
import type { Viewer } from "@/lib/auth";
import { canContribute, canManageUnit, isWithin } from "@/lib/permissions";
import { getRoot } from "@/lib/units";

/**
 * Who may record rosary audio for a unit: verified members of that unit or any unit inside it
 * (a parish member can record for her deanery and diocese), and admins of the unit or above.
 * Platform-default recordings (unit = national) need national admins or any verified member.
 */
export async function canRecordFor(v: Viewer | null, unit: Unit): Promise<boolean> {
  if (!v || !canContribute(v.user)) return false;
  if (canManageUnit(v, unit)) return true;
  if (unit.level === "national") return true;
  const ms = await db.select({ path: schema.units.path }).from(schema.memberships)
    .innerJoin(schema.units, eq(schema.units.id, schema.memberships.unitId))
    .where(and(eq(schema.memberships.userId, v.id), eq(schema.memberships.status, "approved")));
  return ms.some((m) => isWithin(m.path, unit.path));
}

/** Recordings are reviewed by admins of their unit or any unit above it; platform recordings by national admins. */
export async function canReviewAudio(v: Viewer | null, unitId: string | null): Promise<boolean> {
  if (!v) return false;
  const unit = unitId ? (await db.select().from(schema.units).where(eq(schema.units.id, unitId)))[0] : await getRoot();
  return !!unit && canManageUnit(v, unit);
}

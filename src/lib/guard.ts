import { getViewer, isEnvSuperAdmin, type Viewer } from "./auth";
import { getUnit } from "./units";
import { canManageUnit, canContribute } from "./permissions";
import type { Unit } from "@/db/schema";
import { unstable_rethrow } from "next/navigation";

export type ActionState = { ok?: boolean; error?: string; message?: string; redirect?: string } | null;

export class ActionError extends Error {}
export const fail = (msg: string): never => { throw new ActionError(msg); };

export async function requireViewer(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) fail("Please sign in first.");
  return v!;
}

export async function requireVerified(): Promise<Viewer> {
  const v = await requireViewer();
  if (!canContribute(v.user)) fail("Your membership is waiting for approval by your parish admin. You can browse, but not post yet.");
  return v;
}

export async function requireManage(unitId: string): Promise<{ viewer: Viewer; unit: Unit }> {
  const viewer = await requireViewer();
  const unit = await getUnit(unitId);
  if (!unit) fail("Unit not found.");
  if (!canManageUnit(viewer, unit!)) fail("Only admins of this unit (or above) can do that.");
  return { viewer, unit: unit! };
}

export async function requireSuper(): Promise<Viewer> {
  const v = await requireViewer();
  if (!v.isSuperAdmin) fail("Only the super-admin can do that.");
  return v;
}

/** Backup and AI usage: the username must be on the live SUPER_ADMIN_USERNAME(S) list. */
export async function requireEnvSuper(): Promise<Viewer> {
  const v = await requireViewer();
  if (!isEnvSuperAdmin(v)) fail("Only the site's env super-admin can do that.");
  return v;
}

/** Wrap an action body so thrown ActionErrors become a friendly message. */
export async function attempt(fn: () => Promise<ActionState | void>): Promise<ActionState> {
  try {
    return (await fn()) ?? { ok: true };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof ActionError || (e instanceof Error && (e as Error & { userFacing?: boolean }).userFacing)) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
export const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true" || fd.get(k) === "1";

/**
 * Membership approval routing. A request goes to the admins of the parish (or station).
 * If that unit has no admin, or nobody acts within ESCALATE_DAYS, it moves up a level:
 * deanery, then diocese, then province, then national.
 */
import type { Level } from "./permissions";

export const ESCALATE_DAYS = Number(process.env.APPROVAL_ESCALATE_DAYS ?? 7);

export interface ChainNode { unitId: string; level: Level; adminCount: number }
export interface Routing { unitId: string; level: Level; reason: "own-unit" | "no-admin" | "timeout" | "nobody" ; steps: number }

/** chain[0] is the unit she asked to join; the rest are its ancestors up to national. */
export function resolveApprover(chain: ChainNode[], requestedAt: Date, now: Date = new Date(), days = ESCALATE_DAYS): Routing {
  if (chain.length === 0) throw new Error("empty chain");
  const staffed = chain.filter((n) => n.adminCount > 0);
  const top = chain[chain.length - 1];
  if (staffed.length === 0) return { unitId: top.unitId, level: top.level, reason: "nobody", steps: 0 };
  const steps = Math.max(0, Math.floor((now.getTime() - requestedAt.getTime()) / (days * 86_400_000)));
  const pick = staffed[Math.min(steps, staffed.length - 1)];
  let reason: Routing["reason"] = "own-unit";
  if (steps > 0 && pick.unitId !== staffed[0].unitId) reason = "timeout";
  else if (pick.unitId !== chain[0].unitId) reason = "no-admin";
  return { unitId: pick.unitId, level: pick.level, reason, steps };
}

export function routingLabel(r: Routing): string {
  switch (r.reason) {
    case "own-unit": return "With the parish admins";
    case "no-admin": return `No admin below yet, so it's with the ${r.level} admins`;
    case "timeout": return `Waited over ${ESCALATE_DAYS * r.steps} days, moved up to the ${r.level} admins`;
    default: return "Waiting for the national admins";
  }
}

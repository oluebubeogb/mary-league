"use server";
import { refresh } from "next/cache";
import { db, schema } from "@/db";
import { and, eq, sql } from "drizzle-orm";
import { attempt, fail, str, bool, requireVerified, requireViewer, type ActionState } from "@/lib/guard";
import { canManageUnit, isMinor } from "@/lib/permissions";
import { checkText, initialStatus, flagsFor, REPORTS_TO_HIDE } from "@/lib/moderation";
import { getSettings } from "@/lib/settings";
import { aiAvailable } from "@/lib/ai";
import { enqueue } from "@/lib/queue";
import { notifyUnit, notifyUsers } from "@/lib/notify";
import { getUnit, getChain } from "@/lib/units";
import { rateLimit } from "@/lib/ratelimit";
import { audit } from "@/lib/audit";

async function screen(text: string, birthYear: number | null) {
  const s = await getSettings();
  const check = checkText(text, s.blockedWords, s.wellbeingWords);
  const minor = isMinor(birthYear);
  const ai = await aiAvailable();
  return { status: initialStatus({ isMinor: minor, check, aiAvailable: ai, strict: s.strictModeration }), flags: flagsFor(check, minor), wellbeing: check.wellbeing.length > 0, ai };
}

const TARGETS = { post: schema.posts, event: schema.events, album: schema.albums } as const;

export async function addCommentAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const v = await requireVerified();
    if (!(await rateLimit(`comment:${v.id}`, 10, 600))) fail("You're commenting very fast. Please wait a few minutes.");
    const targetType = str(fd, "targetType") as keyof typeof TARGETS;
    const targetId = str(fd, "targetId");
    const body = str(fd, "body").slice(0, 1500);
    if (!TARGETS[targetType]) fail("Unknown item.");
    if (body.length < 2) fail("Write a comment first.");
    const table = TARGETS[targetType];
    const [target] = await db.select({ unitId: table.unitId }).from(table).where(eq(table.id, targetId));
    if (!target) fail("Item not found.");
    const r = await screen(body, v.user.birthYear);
    const [c] = await db.insert(schema.comments).values({ targetType, targetId, unitId: target!.unitId, authorId: v.id, body, status: r.status, flags: r.flags }).returning();
    if (r.status === "checking") await enqueue("moderate", { type: "comment", id: c.id });
    if (r.status === "held") await notifyUnit(target!.unitId, { kind: r.wellbeing ? "wellbeing" : "moderation", title: r.wellbeing ? "A comment may need pastoral care" : "A comment is waiting for review", link: "/admin/moderation" }, { includeCarers: r.wellbeing });
    refresh();
    return { ok: true, message: r.status === "visible" ? "Posted." : "Thank you! Your comment will appear after a quick check." };
  });
}

export async function submitPrayerAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const v = await requireVerified();
    if (!(await rateLimit(`prayer:${v.id}`, 5, 3600))) fail("You've shared several requests this hour. Please try again later.");
    const body = str(fd, "body").slice(0, 1000);
    if (body.length < 5) fail("Write your prayer intention.");
    const unitId = str(fd, "unitId");
    const [m] = await db.select().from(schema.memberships).where(and(eq(schema.memberships.userId, v.id), eq(schema.memberships.unitId, unitId), eq(schema.memberships.status, "approved")));
    const unit = await getUnit(unitId);
    if (!unit || (!m && !canManageUnit(v, unit))) fail("Choose one of your parishes.");
    const visibility = ["unit", "diocese", "national"].includes(str(fd, "visibility")) ? str(fd, "visibility") : "unit";
    const chain = await getChain(unit!);
    const scope = visibility === "national" ? chain[0] : visibility === "diocese" ? (chain.find((u) => u.level === "diocese") ?? unit!) : unit!;
    const r = await screen(body, v.user.birthYear);
    const [p] = await db.insert(schema.prayerRequests).values({
      unitId: unit!.id, scopeUnitId: scope.id, authorId: v.id, body, visibility, anonymous: bool(fd, "anonymous"),
      status: r.status, flags: r.flags, wellbeingFlag: r.wellbeing, expiresAt: new Date(Date.now() + 30 * 86_400_000),
    }).returning();
    if (r.status === "checking") await enqueue("moderate", { type: "prayer", id: p.id });
    if (r.status === "held") await notifyUnit(unit!.id, { kind: r.wellbeing ? "wellbeing" : "moderation", title: r.wellbeing ? "A prayer request may need pastoral care" : "A prayer request is waiting for review", link: "/admin/moderation" }, { includeCarers: r.wellbeing });
    refresh();
    return { ok: true, message: r.status === "visible" ? "Your request is shared. We are praying with you." : "Thank you. Your request will be shared after a quick check. We are praying with you." };
  });
}

export async function prayedAction(fd: FormData) {
  const v = await requireViewer();
  const id = str(fd, "id");
  const ins = await db.insert(schema.prayedMarks).values({ requestId: id, userId: v.id }).onConflictDoNothing().returning();
  if (ins.length) await db.update(schema.prayerRequests).set({ prayedCount: sql`${schema.prayerRequests.prayedCount} + 1` }).where(eq(schema.prayerRequests.id, id));
  refresh();
}

export async function reportAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return attempt(async () => {
    const v = await requireViewer();
    const targetType = str(fd, "targetType");
    const targetId = str(fd, "targetId");
    const table = targetType === "comment" ? schema.comments : targetType === "prayer" ? schema.prayerRequests : null;
    if (!table) fail("Can't report this.");
    const ins = await db.insert(schema.reports).values({ targetType, targetId, reporterId: v.id, reason: str(fd, "reason").slice(0, 300) || null }).onConflictDoNothing().returning();
    if (ins.length) {
      const [row] = await db.update(table!).set({ reportCount: sql`${table!.reportCount} + 1` }).where(eq(table!.id, targetId)).returning();
      if (row && row.reportCount >= REPORTS_TO_HIDE && row.status === "visible") await db.update(table!).set({ status: "held" }).where(eq(table!.id, targetId));
      if (row) await notifyUnit(row.unitId, { kind: "report", title: "Something was reported", link: "/admin/moderation" });
    }
    refresh();
    return { ok: true, message: "Thanks for telling us. An admin will look at it." };
  });
}

/** Approve or remove a held/reported comment or prayer request. */
export async function moderateAction(fd: FormData) {
  const v = await requireViewer();
  const type = str(fd, "type");
  const id = str(fd, "id");
  const decision = str(fd, "decision");
  const table = type === "comment" ? schema.comments : schema.prayerRequests;
  const [row] = await db.select().from(table).where(eq(table.id, id));
  if (!row) return;
  const unit = await getUnit(row.unitId);
  if (!unit || !canManageUnit(v, unit)) throw new Error("Not allowed");
  await db.update(table).set({ status: decision === "approve" ? "visible" : "removed" }).where(eq(table.id, id));
  await db.update(schema.reports).set({ resolved: true }).where(and(eq(schema.reports.targetType, type), eq(schema.reports.targetId, id)));
  await audit(v.id, `${type}.${decision}`, { unitId: unit.id, targetType: type, targetId: id, before: { status: row.status } });
  refresh();
}

export async function decideMembershipAction(fd: FormData) {
  const v = await requireViewer();
  const id = str(fd, "membershipId");
  const decision = str(fd, "decision");
  const [m] = await db.select().from(schema.memberships).where(eq(schema.memberships.id, id));
  if (!m || m.status !== "pending") return;
  const unit = await getUnit(m.unitId);
  if (!unit || !canManageUnit(v, unit)) throw new Error("Not allowed");
  let unitId = m.unitId;
  const linkTo = str(fd, "linkUnitId");
  if (decision === "approve" && linkTo) {
    const target = await getUnit(linkTo);
    if (target && target.path.startsWith(unit.path) && (target.level === "parish" || target.level === "station")) unitId = target.id;
  }
  if (decision === "approve") {
    await db.update(schema.memberships).set({ status: "approved", unitId, approvedBy: v.id, decidedAt: new Date() }).where(eq(schema.memberships.id, id));
    await db.update(schema.users).set({ status: "verified" }).where(and(eq(schema.users.id, m.userId), eq(schema.users.status, "pending")));
    await notifyUsers([m.userId], { kind: "membership", title: "Welcome! Your membership is approved", body: "You can now comment, share prayer requests and suggest photos.", link: "/account" });
  } else {
    await db.update(schema.memberships).set({ status: "rejected", approvedBy: v.id, decidedAt: new Date() }).where(eq(schema.memberships.id, id));
    await notifyUsers([m.userId], { kind: "membership", title: "Your membership request was not approved", body: "Please speak to your parish admin or choose another parish.", link: "/account" });
  }
  await audit(v.id, `membership.${decision}`, { unitId: unit.id, targetType: "membership", targetId: id });
  refresh();
}

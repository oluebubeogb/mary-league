/** Group announcements: in-app notification for every member, plus email by each member's preference. */
import { db, schema } from "@/db";
import { and, eq, inArray } from "drizzle-orm";
import { excerpt } from "@/lib/markdown";
import { getGroup, groupName, memberIds } from "@/lib/groups";
import { notifyUsers } from "@/lib/notify";
import { activityEmail } from "./templates";
import { appUrl, footerFor, getPrefs, isSeedEmail, queueEmail } from "./index";

export async function sendGroupAnnouncement(messageId: string) {
  const [m] = await db.select().from(schema.groupMessages).where(eq(schema.groupMessages.id, messageId));
  if (!m || m.kind !== "announcement" || m.deletedAt) return { skipped: "not an announcement" };
  const [seed] = await db.select({ id: schema.seedItems.id }).from(schema.seedItems).where(eq(schema.seedItems.ref, messageId)).limit(1);
  if (seed) return { skipped: "seed" };
  const g = await getGroup(m.groupId);
  if (!g || g.archivedAt) return { skipped: "no group" };
  const claim = await db.insert(schema.activitySent).values({ kind: "group", targetId: messageId }).onConflictDoNothing().returning();
  if (!claim.length) return { skipped: "already sent" };
  const name = groupName(g, g.unit);
  const [author] = m.authorId ? await db.select({ name: schema.users.displayName }).from(schema.users).where(eq(schema.users.id, m.authorId)) : [];
  const files = await db.select({ n: schema.groupAttachments.id }).from(schema.groupAttachments).where(eq(schema.groupAttachments.messageId, m.id));
  const text = excerpt(m.body, 400) || (files.length ? `📎 ${files.length} attachment${files.length === 1 ? "" : "s"}` : "");
  const title = excerpt(m.body, 80) || "New announcement";
  const url = `${appUrl()}/groups/${g.id}?m=${m.id}`;
  const ids = (await memberIds(g)).filter((id) => id !== m.authorId);
  if (!ids.length) return { instant: 0, digest: 0 };
  await notifyUsers(ids, { kind: "group", title: `📣 ${name}: ${title}`, body: author ? `From ${author.name}` : undefined, link: `/groups/${g.id}` });
  const users = await db.select().from(schema.users).where(and(inArray(schema.users.id, ids)));
  let instant = 0, digest = 0;
  for (const u of users) {
    if (!u.email || u.status === "suspended" || isSeedEmail(u.email)) continue;
    const prefs = await getPrefs(u.id);
    const mode = prefs.allOff ? "off" : prefs.groupAnnouncements;
    if (mode === "off") continue;
    if (mode === "digest") {
      await db.insert(schema.activityDigest).values({ userId: u.id, kind: "group", unitId: g.unitId, targetId: m.id, title, summary: text, url, unitName: name });
      digest++; continue;
    }
    const msg = activityEmail(appUrl(), { name: u.displayName.split(/\s+/)[0], item: { kind: "group", unitName: name, title, summary: text, url, authorName: author?.name ?? null }, footer: footerFor(`You get this because you're in the group “${name}”.`, u.id, "groupAnnouncements") });
    await queueEmail(u.email, msg, { userId: u.id, kind: "group", unsubscribe: { userId: u.id, kind: "groupAnnouncements" } });
    instant++;
  }
  await db.update(schema.activitySent).set({ recipients: instant + digest }).where(and(eq(schema.activitySent.kind, "group"), eq(schema.activitySent.targetId, messageId)));
  return { instant, digest };
}

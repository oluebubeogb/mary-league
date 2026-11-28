/**
 * Activity emails: when news, an announcement, an event, a photo album or a rosary recording is
 * published in a unit, email the members of that unit and every unit below it (who have an email),
 * following each member's preference: instant, daily digest, or off.
 */
import { db, schema } from "@/db";
import { and, asc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { enqueue } from "@/lib/queue";
import { excerpt } from "@/lib/markdown";
import { getChain, urlFromChain } from "@/lib/units";
import { sectionUrl } from "@/lib/content";
import { fmtDate, fmtTime } from "@/lib/format";
import { languageLabel } from "@/lib/rosary-server";
import { activityEmail, digestEmail, type ActivityItem, type ActivityKind } from "./templates";
import { appUrl, footerFor, getPrefs, isSeedEmail, queueEmail, type PrefKey } from "./index";

export const PREF_FOR: Record<ActivityKind, PrefKey> = { news: "news", announcement: "announcements", event: "events", reminder: "reminders", album: "albums", rosary: "rosary", group: "groupAnnouncements" };

/** Fire-and-forget hook used by the content actions. Never throws into the caller. */
export async function queueActivity(kind: ActivityKind, targetId: string, opts: { delaySec?: number } = {}) {
  try {
    const delay = (opts.delaySec ?? 0) * 1000;
    await enqueue("email.activity", { kind, targetId }, delay ? { delay, jobId: `act-${kind}-${targetId}` } : {});
  } catch (e) { console.error("[mail] queueActivity", e); }
}
export const albumDelaySec = () => Number(process.env.ALBUM_EMAIL_DELAY_SEC ?? 600);

const jpg = (key: string | null | undefined) => {
  if (!key) return null;
  if (/^https?:\/\//.test(key)) return key;
  const p = key.startsWith("/") ? key : `/media/${key}`;
  return `${appUrl()}${p}${p.endsWith(".webp") && p.startsWith("/media/") ? "?fmt=jpg" : ""}`;
};

async function isSeedContent(id: string) {
  const [r] = await db.select({ id: schema.seedItems.id }).from(schema.seedItems).where(eq(schema.seedItems.ref, id)).limit(1);
  return !!r;
}

type Built = { item: ActivityItem; unit: typeof schema.units.$inferSelect; authorId: string | null; dedupeKey?: string };

/** Load the content and turn it into an email item (null when it isn't public/published). */
export async function buildItem(kind: ActivityKind, targetId: string): Promise<Built | null> {
  const app = appUrl();
  const unitAndUrl = async (unitId: string) => {
    const [unit] = await db.select().from(schema.units).where(eq(schema.units.id, unitId));
    if (!unit) return null;
    return { unit, base: urlFromChain(await getChain(unit)) };
  };
  if (kind === "news" || kind === "announcement") {
    const [p] = await db.select().from(schema.posts).where(eq(schema.posts.id, targetId));
    if (!p || p.status !== "published") return null;
    const u = await unitAndUrl(p.unitId); if (!u) return null;
    return { unit: u.unit, authorId: p.authorId, item: { kind: p.kind === "announcement" ? "announcement" : "news", unitName: u.unit.name, title: p.title, summary: excerpt(p.body, 220), url: `${app}${sectionUrl(u.base, "news")}/${p.id}`, imageUrl: jpg(p.coverImage) } };
  }
  if (kind === "event" || kind === "reminder") {
    const [e] = await db.select().from(schema.events).where(eq(schema.events.id, targetId));
    if (!e) return null;
    const u = await unitAndUrl(e.unitId); if (!u) return null;
    return { unit: u.unit, authorId: e.createdBy, item: { kind, unitName: u.unit.name, title: e.title, summary: excerpt(e.description, 200), url: `${app}${sectionUrl(u.base, "events")}/${e.id}`, startsAt: e.startsAt, endsAt: e.endsAt, allDay: e.allDay, venue: e.venue } };
  }
  if (kind === "album") {
    const [a] = await db.select().from(schema.albums).where(eq(schema.albums.id, targetId));
    if (!a) return null;
    const pub = await db.select().from(schema.photos).where(and(eq(schema.photos.albumId, a.id), eq(schema.photos.status, "published"))).orderBy(asc(schema.photos.sortOrder), asc(schema.photos.createdAt));
    if (!pub.length) return null;
    const cover = pub.find((p) => p.id === a.coverPhotoId) ?? pub[0];
    const u = await unitAndUrl(a.unitId); if (!u) return null;
    return { unit: u.unit, authorId: a.createdBy, item: { kind, unitName: u.unit.name, title: a.title, summary: excerpt(a.description, 200), url: `${app}${sectionUrl(u.base, "gallery")}/${a.id}`, imageUrl: jpg(`${cover.key}-md.webp`), photoCount: pub.length } };
  }
  if (kind === "rosary") {
    const [r] = await db.select().from(schema.rosaryAudio).where(eq(schema.rosaryAudio.id, targetId));
    if (!r || r.status !== "approved" || r.source !== "human") return null;
    let unit: typeof schema.units.$inferSelect | undefined; let base = "/";
    if (r.unitId) { const u = await unitAndUrl(r.unitId); if (!u) return null; unit = u.unit; base = u.base; }
    else [unit] = await db.select().from(schema.units).where(isNull(schema.units.parentId)).limit(1);
    if (!unit) return null;
    const lang = await languageLabel(r.language).catch(() => r.language);
    // One rosary email per unit and language per day, however many prayers were recorded.
    const day = new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
    return { unit, authorId: r.voiceUserId, dedupeKey: `${unit.id}:${r.language}:${day}`, item: { kind, unitName: unit.name, title: `${lang} rosary: a new voice${r.voiceCredit ? ` by ${r.voiceCredit}` : ""}`, summary: `A sister has recorded the “${r.prayerKey.replace(/[-_]/g, " ")}” prayer. Pray along with her voice.`, url: `${app}${sectionUrl(base, "rosary")}` } };
  }
  return null;
}

export type Recipient = { id: string; email: string; name: string; unitName: string };
/** Approved members of the unit or any unit below it, with an email, not suspended, not seed accounts. */
export async function recipientsFor(unitPath: string, excludeUserId?: string | null): Promise<Recipient[]> {
  const rows = await db.execute(sql`
    select distinct on (u.id) u.id, u.email, u.display_name as name, mu.name as unit_name
    from ${schema.users} u
    join ${schema.memberships} m on m.user_id = u.id and m.status = 'approved'
    join ${schema.units} mu on mu.id = m.unit_id
    where mu.path like ${unitPath + "%"} and u.email is not null and u.status <> 'suspended'
    order by u.id, m.is_primary desc`);
  const list = (rows as unknown as { id: string; email: string; name: string; unit_name: string }[]);
  return list.filter((r) => r.id !== excludeUserId && !isSeedEmail(r.email)).map((r) => ({ id: r.id, email: r.email, name: r.name.split(/\s+/)[0] || r.name, unitName: r.unit_name }));
}

/** Worker job: fan one published item out to its audience. Runs at most once per (kind, target). */
export async function fanOutActivity(kind: ActivityKind, targetId: string) {
  if (await isSeedContent(targetId)) return { skipped: "seed" };
  const built = await buildItem(kind, targetId);
  if (!built) return { skipped: "not published" };
  const k = built.item.kind; // a post's kind may have changed since it was queued
  const claimId = built.dedupeKey ?? targetId;
  const claim = await db.insert(schema.activitySent).values({ kind: k, targetId: claimId }).onConflictDoNothing().returning();
  if (!claim.length) return { skipped: "already sent" };
  const people = await recipientsFor(built.unit.path, built.authorId);
  const pref = PREF_FOR[k];
  let instant = 0, digest = 0;
  for (const r of people) {
    const prefs = await getPrefs(r.id);
    const mode = prefs.allOff ? "off" : prefs[pref];
    if (mode === "off") continue;
    if (mode === "digest") {
      const i = built.item;
      const when = i.startsAt ? (i.allDay ? fmtDate(i.startsAt, { weekday: "short" }) : `${fmtDate(i.startsAt, { weekday: "short" })} · ${fmtTime(i.startsAt)} WAT`) : "";
      await db.insert(schema.activityDigest).values({ userId: r.id, kind: k, unitId: built.unit.id, targetId, title: i.title, summary: [when, i.venue, i.summary].filter(Boolean).join(" · "), url: i.url, imageUrl: i.imageUrl ?? null, unitName: i.unitName });
      digest++; continue;
    }
    const msg = activityEmail(appUrl(), { name: r.name, item: built.item, footer: footerFor(`You get this because you're a member of ${r.unitName}.`, r.id, pref) });
    await queueEmail(r.email, msg, { userId: r.id, kind: k, unsubscribe: { userId: r.id, kind: pref } });
    instant++;
  }
  await db.update(schema.activitySent).set({ recipients: instant + digest }).where(and(eq(schema.activitySent.kind, k), eq(schema.activitySent.targetId, claimId)));
  return { instant, digest };
}

/** Hourly: remind members about events starting in roughly a day. */
export async function sendEventReminders(now = new Date()) {
  const from = new Date(now.getTime() + 20 * 3600_000), to = new Date(now.getTime() + 28 * 3600_000);
  const evs = await db.select({ id: schema.events.id, createdAt: schema.events.createdAt }).from(schema.events).where(and(gte(schema.events.startsAt, from), lte(schema.events.startsAt, to)));
  let n = 0;
  for (const e of evs) {
    if (now.getTime() - e.createdAt.getTime() < 6 * 3600_000) continue; // just announced: the "new event" email is enough
    const r = await fanOutActivity("reminder", e.id);
    if ("instant" in r) n++;
  }
  return { events: n };
}

/** Daily (18:00 WAT): one email per member with everything waiting in their digest. */
export async function sendDigests() {
  const pending = await db.select().from(schema.activityDigest).where(isNull(schema.activityDigest.sentAt)).orderBy(asc(schema.activityDigest.createdAt));
  const byUser = new Map<string, typeof pending>();
  for (const p of pending) byUser.set(p.userId, [...(byUser.get(p.userId) ?? []), p]);
  if (!byUser.size) return { users: 0 };
  const users = await db.select().from(schema.users).where(inArray(schema.users.id, [...byUser.keys()]));
  let sent = 0;
  for (const u of users) {
    const rows = byUser.get(u.id)!;
    const prefs = await getPrefs(u.id);
    if (u.email && !prefs.allOff && u.status !== "suspended" && !isSeedEmail(u.email)) {
      const items: ActivityItem[] = rows.filter((r) => prefs[PREF_FOR[r.kind as ActivityKind] ?? "news"] !== "off").map((r) => ({ kind: r.kind as ActivityKind, unitName: r.unitName ?? "", title: r.title, summary: r.summary, url: r.url, imageUrl: r.imageUrl }));
      if (items.length) {
        const msg = digestEmail(appUrl(), { name: u.displayName.split(/\s+/)[0], items, footer: footerFor("You get this daily digest because you chose it in your email preferences.", u.id, "all") });
        await queueEmail(u.email, msg, { userId: u.id, kind: "digest", unsubscribe: { userId: u.id, kind: "all" } });
        sent++;
      }
    }
    await db.update(schema.activityDigest).set({ sentAt: new Date() }).where(inArray(schema.activityDigest.id, rows.map((r) => r.id)));
  }
  // Keep the outbox small: drop delivered bodies after 30 days.
  await db.delete(schema.emailOutbox).where(and(inArray(schema.emailOutbox.status, ["sent", "logged", "skipped"]), lte(schema.emailOutbox.createdAt, new Date(Date.now() - 30 * 86_400_000))));
  return { users: sent };
}

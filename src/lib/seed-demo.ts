/**
 * Optional demo content: units, admins, members, news, events, albums, prayers, images.
 * Everything it creates is recorded in `seed_items`, so remove() deletes exactly that and nothing else.
 * Used by Admin → Demo content (env super-admins only) and by `npm run seed:demo[:remove]`.
 */
import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { and, count, eq, inArray, ne, notInArray, or, lt, max } from "drizzle-orm";
import { db, schema } from "@/db";
import { hashPassword, superAdminUsernames } from "@/lib/auth";
import { validateUsername } from "@/lib/permissions";
import { putObject, deleteObject } from "@/lib/storage";
import { audit } from "@/lib/audit";
import { cleanRich } from "@/lib/markdown";
import {
  SEED_PASSWORD, seedEmail, UNIT_SPECS, SEED_USERS, PHOTO_TEXT, PAGES, POSTS, COMMENTS, EVENTS, ALBUMS, PRAYERS, CARERS, ROSARY_DIALECT,
  GROUPS, CHATS, type UnitKey, type SeedGroupKey,
} from "@/seed/demo-data";
import { cleanChat } from "@/lib/markdown";
import { ensureUnitGroups, unitGroupFor } from "@/lib/groups";
import { storeFiles, type Upload } from "@/lib/chat";
import { simplePdf } from "@/lib/simple-pdf";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Row = typeof schema.seedItems.$inferSelect;
export type SeedStatus = {
  state: "not-loaded" | "partial" | "loaded";
  counts: Record<string, number>;
  users: { username: string; email: string; role: string; unit: string }[];
  units: { key: string; name: string; created: boolean }[];
};
export type SeedResult = { ok: true; message: string; status: SeedStatus; kept?: string[] };

const MARKER = "marker:complete";
const imgDir = () => path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "seed");
const DAY = 86_400_000;

// ---------- dates (Lagos is UTC+1 all year) ----------
function lagosDate(daysFromNow: number, hourWat: number, weekday?: "sat" | "sun"): Date {
  const d = new Date(Date.now() + daysFromNow * DAY + 3_600_000); // shift so UTC fields read as Lagos wall-clock
  if (weekday) {
    const want = weekday === "sat" ? 6 : 0;
    const diff = daysFromNow >= 0 ? (want - d.getUTCDay() + 7) % 7 : -((d.getUTCDay() - want + 7) % 7);
    d.setUTCDate(d.getUTCDate() + diff);
  }
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hourWat - 1, 0, 0));
}
export const seedDates = { lagosDate };
const ago = (days: number, hour = 9) => new Date(Date.now() - days * DAY - ((hour * 7) % 11) * 3_600_000);

// ---------- tracking ----------
async function loadItems(): Promise<Map<string, Row>> {
  const rows = await db.select().from(schema.seedItems);
  return new Map(rows.map((r) => [r.key, r]));
}

class Ctx {
  constructor(public items: Map<string, Row>) {}
  has(key: string) { return this.items.get(key); }
  async track(key: string, kind: string, ref: string, meta?: unknown, tx: Tx | typeof db = db) {
    const [row] = await tx.insert(schema.seedItems).values({ key, kind, ref, meta: (meta ?? null) as object }).returning();
    this.items.set(key, row);
    return row;
  }
  /** Run fn in a transaction and record the result. If the key is already recorded, return the recorded ref. */
  async once(key: string, kind: string, fn: (tx: Tx) => Promise<string | { ref: string; meta?: unknown }>): Promise<string> {
    const have = this.items.get(key);
    if (have) return have.ref;
    let row!: Row;
    await db.transaction(async (tx) => {
      const r = await fn(tx);
      const ref = typeof r === "string" ? r : r.ref;
      const meta = typeof r === "string" ? undefined : r.meta;
      const [x] = await tx.insert(schema.seedItems).values({ key, kind, ref, meta: (meta ?? null) as object }).returning();
      row = x;
    });
    this.items.set(key, row);
    return row.ref;
  }
}

// ---------- images ----------
async function readSeedImage(slug: string): Promise<Buffer> {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("bad image name");
  return fs.readFile(path.join(/*turbopackIgnore: true*/ imgDir(), `${slug}.webp`));
}

/** One re-encoded file (unit picture, cover, post cover, page image). Returns the storage key. */
async function putSingle(c: Ctx, trackKey: string, slug: string, folder: string, opts: { square?: number; width?: number } = {}): Promise<string> {
  const have = c.has(trackKey);
  if (have) return have.ref;
  const src = await readSeedImage(slug);
  const buf = opts.square
    ? await sharp(src).resize({ width: opts.square, height: opts.square, fit: "cover", position: "attention" }).webp({ quality: 80 }).toBuffer()
    : await sharp(src).resize({ width: opts.width ?? 1600, height: opts.width ?? 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 76 }).toBuffer();
  const key = `uploads/seed/${folder}/${crypto.randomUUID()}.webp`;
  await c.track(trackKey, "file", key); // record first, so a crash can never leave an untracked file
  await putObject(key, buf, "image/webp");
  return key;
}

const VARIANTS = { sm: 480, md: 1200, lg: 2048 } as const;
/** Three WebP sizes plus a blur placeholder, like the worker's photo job. Returns the key prefix and metadata. */
async function putPhoto(c: Ctx, trackKey: string, slug: string) {
  const src = await readSeedImage(slug);
  const meta = await sharp(src).metadata();
  const prefix = c.has(trackKey)?.ref ?? `uploads/seed/gallery/${crypto.randomUUID()}`;
  if (!c.has(trackKey)) {
    await c.track(trackKey, "files", prefix, { suffixes: Object.keys(VARIANTS).map((n) => `-${n}.webp`) });
    for (const [n, w] of Object.entries(VARIANTS)) {
      const buf = await sharp(src).resize({ width: w, height: w, fit: "inside", withoutEnlargement: true }).webp({ quality: n === "sm" ? 60 : 75 }).toBuffer();
      await putObject(`${prefix}-${n}.webp`, buf, "image/webp");
    }
  }
  const blur = await sharp(src).resize(16, 16, { fit: "inside" }).webp({ quality: 40 }).toBuffer();
  return { key: prefix, width: meta.width ?? null, height: meta.height ?? null, blur: `data:image/webp;base64,${blur.toString("base64")}` };
}

// ---------- units ----------
async function unitBySlug(slug: string, parentId: string | null) {
  const where = parentId ? and(eq(schema.units.parentId, parentId), eq(schema.units.slug, slug)) : eq(schema.units.level, "national");
  const [u] = await db.select().from(schema.units).where(where);
  return u ?? null;
}

type UnitRow = typeof schema.units.$inferSelect;
async function ensureUnits(c: Ctx): Promise<Record<UnitKey, UnitRow>> {
  const out = {} as Record<UnitKey, UnitRow>;
  const order: UnitKey[] = ["national", "owerri", "umuahia", "urban", "materdei", "theresa"];
  for (const k of order) {
    const spec = UNIT_SPECS[k];
    const parent = spec.parent ? out[spec.parent] : null;
    let unit = await unitBySlug(spec.slug, parent?.id ?? null);
    if (!unit) {
      const id = crypto.randomUUID();
      const tk = `unit:${k}`;
      const existing = c.has(tk);
      if (existing) {
        const [u] = await db.select().from(schema.units).where(eq(schema.units.id, existing.ref));
        if (u) { out[k] = u; continue; }
      }
      await c.once(tk, "unit", async (tx) => {
        await tx.insert(schema.units).values({
          id, level: spec.level, name: spec.name, shortName: spec.shortName, slug: spec.slug, parentId: parent?.id ?? null,
          path: `${parent?.path ?? "/"}${id}/`, depth: parent ? parent.depth + 1 : 0, patron: spec.patron, tagline: spec.tagline,
        });
        return { ref: id, meta: { name: spec.name, slug: spec.slug, parentId: parent?.id ?? null } };
      });
      const [u] = await db.select().from(schema.units).where(eq(schema.units.id, id));
      unit = u;
    }
    out[k] = unit;
  }
  return out;
}

/** Fill the profile picture, cover, tagline and patron. Existing units only get blanks filled; remove puts the blanks back. */
async function decorateUnits(c: Ctx, U: Record<UnitKey, UnitRow>) {
  for (const k of Object.keys(UNIT_SPECS) as UnitKey[]) {
    const spec = UNIT_SPECS[k];
    const createdHere = !!c.has(`unit:${k}`);
    const tk = `unit_edit:${k}`;
    if (c.has(tk)) continue;
    const u = U[k];
    const avatar = !u.avatarImage ? await putSingle(c, `file:unit-avatar:${k}`, spec.avatar, `units/${u.id}`, { square: 384 }) : null;
    // The national page keeps its Marian hero; only provinces and below get a cover photo.
    const cover = spec.cover && !u.coverImage ? await putSingle(c, `file:unit-cover:${k}`, spec.cover, `units/${u.id}`, { width: 1600 }) : null;
    const patch: Partial<UnitRow> = {};
    const prev: Record<string, string | null> = {};
    if (avatar) { prev.avatarImage = u.avatarImage; patch.avatarImage = avatar; }
    if (cover) { prev.coverImage = u.coverImage; patch.coverImage = cover; }
    if (!u.tagline) { prev.tagline = u.tagline; patch.tagline = spec.tagline; }
    if (!u.patron && spec.patron) { prev.patron = u.patron; patch.patron = spec.patron; }
    if (Object.keys(patch).length) await db.update(schema.units).set(patch).where(eq(schema.units.id, u.id));
    // For units the seed created there is nothing to restore (they are deleted whole).
    await c.track(tk, "unit_edit", u.id, createdHere ? { created: true } : { prev, applied: patch });
    U[k] = { ...u, ...patch };
  }
}

// ---------- users ----------
async function ensureUsers(c: Ctx, U: Record<UnitKey, UnitRow>) {
  const hash = await hashPassword(SEED_PASSWORD);
  const ids: Record<string, string> = {};
  for (const s of SEED_USERS) {
    const tk = `user:${s.username}`;
    const have = c.has(tk);
    if (have) { ids[s.username] = have.ref; continue; }
    ids[s.username] = await c.once(tk, "user", async (tx) => {
      const [u] = await tx.insert(schema.users).values({
        username: s.username, displayName: s.displayName, birthYear: s.birthYear, email: seedEmail(s.username), passwordHash: hash,
        status: "verified", isSuperAdmin: false,
      }).returning();
      return u.id;
    });
  }
  for (const s of SEED_USERS) {
    const unit = U[s.unit];
    if (s.role === "admin") {
      await c.once(`admin:${s.username}`, "unit_admin", async (tx) => {
        await tx.insert(schema.unitAdmins).values({ unitId: unit.id, userId: ids[s.username] }).onConflictDoNothing();
        return `${unit.id}:${ids[s.username]}`;
      });
    }
    if (s.role === "member" || (s.unit === "materdei" || s.unit === "theresa")) {
      await c.once(`member:${s.username}`, "membership", async (tx) => {
        const [m] = await tx.insert(schema.memberships).values({
          userId: ids[s.username], unitId: unit.id, isPrimary: true, status: "approved",
          approvedBy: ids[SEED_USERS.find((x) => x.role === "admin" && x.unit === s.unit)?.username ?? s.username] ?? null, decidedAt: new Date(),
        }).returning();
        return m.id;
      });
    }
  }
  return ids;
}

// ---------- content ----------
async function seedPages(c: Ctx, U: Record<UnitKey, UnitRow>, ids: Record<string, string>) {
  const authorOf = (k: UnitKey) => ids[SEED_USERS.find((x) => x.role === "admin" && x.unit === k)!.username];
  for (const [k, pages] of Object.entries(PAGES) as [UnitKey, NonNullable<(typeof PAGES)[UnitKey]>][]) {
    for (const [kind, v] of Object.entries(pages) as [string, { title: string; body: string }][]) {
      const tk = `page:${k}:${kind}`;
      if (c.has(tk)) continue;
      const body = cleanRich(v.body);
      await c.once(tk, "page", async (tx) => {
        const [cur] = await tx.select().from(schema.pages).where(and(eq(schema.pages.unitId, U[k].id), eq(schema.pages.kind, kind), eq(schema.pages.locale, "en")));
        if (cur) {
          await tx.update(schema.pages).set({ title: v.title, body, updatedBy: authorOf(k), updatedAt: new Date() }).where(eq(schema.pages.id, cur.id));
          return { ref: cur.id, meta: { existed: true, prev: { title: cur.title, body: cur.body, updatedBy: cur.updatedBy }, applied: { body } } };
        }
        const [n] = await tx.insert(schema.pages).values({ unitId: U[k].id, kind, title: v.title, body, updatedBy: authorOf(k) }).returning();
        return { ref: n.id, meta: { existed: false } };
      });
    }
  }
}

async function seedPosts(c: Ctx, U: Record<UnitKey, UnitRow>, ids: Record<string, string>) {
  const interests = await db.select().from(schema.interests);
  const iid = (slug?: string) => interests.find((i) => i.slug === slug)?.id ?? null;
  const postIds: Record<string, string> = {};
  for (const p of POSTS) {
    const tk = `post:${p.id}`;
    if (c.has(tk)) { postIds[p.id] = c.has(tk)!.ref; continue; }
    const cover = p.cover ? await putSingle(c, `file:post-cover:${p.id}`, p.cover, `posts/${U[p.unit].id}`, { width: 1400 }) : null;
    postIds[p.id] = await c.once(tk, "post", async (tx) => {
      const when = ago(p.daysAgo, 8 + (p.daysAgo % 9));
      const [r] = await tx.insert(schema.posts).values({
        unitId: U[p.unit].id, authorId: ids[p.author], kind: p.kind ?? "news", title: p.title, body: cleanRich(p.body), coverImage: cover,
        cascadeDown: !!p.cascade, interestId: iid(p.interest), status: "published", publishedAt: when, updatedAt: when,
      }).returning();
      return r.id;
    });
  }
  for (const cm of COMMENTS) {
    await c.once(`comment:${cm.id}`, "comment", async (tx) => {
      const post = POSTS.find((x) => x.id === cm.post)!;
      const [r] = await tx.insert(schema.comments).values({
        targetType: "post", targetId: postIds[cm.post], unitId: U[post.unit].id, authorId: ids[cm.author], body: cm.body, status: "visible", createdAt: ago(cm.daysAgo, 15),
      }).returning();
      return r.id;
    });
  }
}

async function seedEvents(c: Ctx, U: Record<UnitKey, UnitRow>, ids: Record<string, string>) {
  const interests = await db.select().from(schema.interests);
  const eventIds: Record<string, string> = {};
  for (const e of EVENTS) {
    eventIds[e.id] = await c.once(`event:${e.id}`, "event", async (tx) => {
      const starts = lagosDate(e.inDays, e.hour, e.weekday);
      const [r] = await tx.insert(schema.events).values({
        unitId: U[e.unit].id, title: e.title, description: cleanRich(e.description), venue: e.venue, startsAt: starts,
        endsAt: new Date(starts.getTime() + (e.hours ?? 2) * 3_600_000), cascadeDown: !!e.cascade,
        interestId: interests.find((i) => i.slug === e.interest)?.id ?? null, createdBy: ids[e.author],
      }).returning();
      return r.id;
    });
  }
  return eventIds;
}

async function seedAlbums(c: Ctx, U: Record<UnitKey, UnitRow>, ids: Record<string, string>, eventIds: Record<string, string>) {
  for (const a of ALBUMS) {
    const tk = `album:${a.id}`;
    if (c.has(tk)) continue;
    // Prepare every photo's files first (each is tracked as it is written), then create the rows in one transaction.
    const prepared = [] as Awaited<ReturnType<typeof putPhoto>>[];
    for (const slug of a.photos) prepared.push(await putPhoto(c, `photo-files:${a.id}:${slug}`, slug));
    await c.once(tk, "album", async (tx) => {
      const when = ago(a.daysAgo, 17);
      const [al] = await tx.insert(schema.albums).values({
        unitId: U[a.unit].id, title: a.title, description: a.description, eventId: a.event ? eventIds[a.event] : null, createdBy: ids[a.author], createdAt: when,
      }).returning();
      let first: string | null = null;
      for (const [i, slug] of a.photos.entries()) {
        const pr = prepared[i];
        const [ph] = await tx.insert(schema.photos).values({
          albumId: al.id, unitId: U[a.unit].id, key: pr.key, width: pr.width, height: pr.height, blurDataUrl: pr.blur,
          altText: PHOTO_TEXT[slug].alt, caption: PHOTO_TEXT[slug].caption, consentConfirmed: true, status: "published",
          uploadedBy: ids[a.author], reviewedBy: ids[a.author], sortOrder: i, createdAt: new Date(when.getTime() + i * 1000),
        }).returning();
        if (!first) first = ph.id;
      }
      if (first) await tx.update(schema.albums).set({ coverPhotoId: first }).where(eq(schema.albums.id, al.id));
      return al.id;
    });
  }
}

async function seedPrayers(c: Ctx, U: Record<UnitKey, UnitRow>, ids: Record<string, string>) {
  const voters = SEED_USERS.filter((u) => u.role === "member").map((u) => ids[u.username]);
  for (const p of PRAYERS) {
    await c.once(`prayer:${p.id}`, "prayer", async (tx) => {
      const unit = U[p.unit];
      const chain = unit.path.split("/").filter(Boolean);
      const scopeId = p.scope === "national" ? chain[0] : p.scope === "diocese" ? (Object.values(U).find((x) => x.level === "diocese" && chain.includes(x.id))?.id ?? unit.id) : unit.id;
      const [r] = await tx.insert(schema.prayerRequests).values({
        unitId: unit.id, scopeUnitId: scopeId, authorId: ids[p.author], body: p.body, visibility: p.scope === "national" ? "national" : p.scope === "diocese" ? "diocese" : "unit",
        anonymous: !!p.anonymous, status: "visible", prayedCount: p.prayed, expiresAt: new Date(Date.now() + 30 * DAY), createdAt: ago(p.daysAgo, 12),
      }).returning();
      // A few real "I prayed" marks so the counter and the button behave like real data.
      for (const v of voters.slice(0, Math.min(3, voters.length))) await tx.insert(schema.prayedMarks).values({ requestId: r.id, userId: v }).onConflictDoNothing();
      return r.id;
    });
  }
}

async function seedCarers(c: Ctx, U: Record<UnitKey, UnitRow>) {
  for (const k of CARERS) {
    await c.once(`carer:${k.id}`, "carer", async (tx) => {
      const [r] = await tx.insert(schema.carers).values({ unitId: U[k.unit].id, role: k.role, title: k.title, name: k.name, note: k.note }).returning();
      return r.id;
    });
  }
}

async function seedRosaryDialect(c: Ctx) {
  const d = ROSARY_DIALECT;
  const [have] = await db.select().from(schema.rosaryLanguages).where(eq(schema.rosaryLanguages.code, d.code));
  if (have && !c.has(`rosary_language:${d.code}`)) return; // someone else already added it: leave it alone
  await c.once(`rosary_language:${d.code}`, "rosary_language", async (tx) => {
    await tx.insert(schema.rosaryLanguages).values({ ...d, enabled: true, sortOrder: 5 }).onConflictDoNothing();
    return d.code;
  });
}

// ---------- groups & chat ----------
/** Custom groups, members, a join request and conversations (inserted directly: no notifications, no email). */
async function seedGroups(c: Ctx, U: Record<UnitKey, UnitRow>, ids: Record<string, string>) {
  await ensureUnitGroups();
  const G = {} as Record<SeedGroupKey, string>;
  for (const k of ["national", "owerri", "umuahia"] as const) G[k] = (await unitGroupFor(U[k].id))!.id;
  for (const g of GROUPS) {
    G[g.key] = await c.once(`group:${g.key}`, "group", async (tx) => {
      const [row] = await tx.insert(schema.groups).values({ unitId: U[g.unit].id, kind: "custom", name: g.name, description: g.description, createdBy: ids[g.admins[0]], createdAt: new Date(Date.now() - 6 * DAY) }).returning();
      const rows = [
        ...g.admins.map((u) => ({ userId: ids[u], role: "admin", status: "active" })),
        ...g.members.map((u) => ({ userId: ids[u], role: "member", status: "active" })),
        ...(g.pending ?? []).map((p) => ({ userId: ids[p.username], role: "member", status: "pending", note: p.note })),
      ];
      await tx.insert(schema.groupMembers).values(rows.map((r) => ({ ...r, groupId: row.id, decidedBy: r.status === "active" ? ids[g.admins[0]] : null, decidedAt: r.status === "active" ? new Date() : null })));
      return row.id;
    });
  }
  const M: Record<string, string> = {};
  for (const m of CHATS) {
    const key = `group_message:${m.id}`;
    const have = c.has(key);
    if (have) { M[m.id] = have.ref; continue; }
    const uploads: Upload[] = [];
    if (m.image) uploads.push({ name: `${m.image}.webp`, buf: await readSeedImage(m.image) });
    if (m.pdf) uploads.push({ name: m.pdf.name, buf: simplePdf(m.pdf.title, m.pdf.lines) });
    if (m.csv) uploads.push({ name: m.csv.name, buf: Buffer.from(m.csv.rows.map((r) => r.map((x) => (/[",]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x)).join(",")).join("\n") + "\n", "utf8") });
    let files: Awaited<ReturnType<typeof storeFiles>> = { ok: true, files: [] };
    if (uploads.length) {
      files = await storeFiles(G[m.group], uploads);
      if (!files.ok) throw new Error(`Seed attachment failed: ${files.error}`);
      for (const f of files.files) { await c.track(`gfile:${m.id}:${f.key}`, "file", f.key); if (f.thumbKey) await c.track(`gfile:${m.id}:${f.thumbKey}`, "file", f.thumbKey); }
    }
    const at = new Date(Date.now() - m.minsAgo * 60_000);
    M[m.id] = await c.once(key, "group_message", async (tx) => {
      const [row] = await tx.insert(schema.groupMessages).values({
        groupId: G[m.group], authorId: ids[m.by], kind: m.kind ?? "message", body: cleanChat(m.html), replyToId: m.replyTo ? M[m.replyTo] ?? null : null,
        linkPreview: m.preview ?? null, pinnedAt: m.pin ? at : null, pinnedBy: m.pin ? ids[m.by] : null, createdAt: at, updatedAt: at,
      }).returning();
      if (files.ok && files.files.length) await tx.insert(schema.groupAttachments).values(files.files.map((f) => ({ ...f, messageId: row.id, groupId: G[m.group], createdAt: at })));
      const reacts = (m.reactions ?? []).flatMap(([emoji, users]) => users.filter((u) => ids[u]).map((u) => ({ messageId: row.id, userId: ids[u], emoji })));
      if (reacts.length) await tx.insert(schema.groupReactions).values(reacts).onConflictDoNothing();
      return row.id;
    });
  }
  for (const id of new Set(Object.values(G))) await refreshLastMessage(id);
}

async function refreshLastMessage(groupId: string) {
  const [r] = await db.select({ at: max(schema.groupMessages.createdAt) }).from(schema.groupMessages).where(and(eq(schema.groupMessages.groupId, groupId)));
  await db.update(schema.groups).set({ lastMessageAt: r?.at ?? null }).where(eq(schema.groups.id, groupId));
}

// ---------- public API ----------
export async function demoSeedStatus(): Promise<SeedStatus> {
  const rows = await db.select({ kind: schema.seedItems.kind, n: count() }).from(schema.seedItems).groupBy(schema.seedItems.kind);
  const n = (k: string) => rows.find((r) => r.kind === k)?.n ?? 0;
  const total = rows.filter((r) => r.kind !== "lock").reduce((a, r) => a + r.n, 0);
  const state: SeedStatus["state"] = n("marker") ? "loaded" : total ? "partial" : "not-loaded";
  const counts: Record<string, number> = {
    "Accounts": n("user"), "Units created": n("unit"), "Pages": n("page"), "News posts": n("post"), "Events": n("event"),
    "Albums": n("album"), "Photos": n("files"), "Comments": n("comment"), "Prayer requests": n("prayer"), "Contacts (chaplain, matron)": n("carer"),
    "Rosary dialects": n("rosary_language"), "Groups": n("group"), "Chat messages": n("group_message"), "Image files stored": n("file") + n("files") * Object.keys(VARIANTS).length,
  };
  const made = state === "not-loaded" ? [] : await db.select().from(schema.seedItems).where(eq(schema.seedItems.kind, "unit"));
  return {
    state, counts,
    users: state === "not-loaded" ? [] : SEED_USERS.map((u) => ({ username: u.username, email: seedEmail(u.username), role: u.role, unit: UNIT_SPECS[u.unit].name })),
    units: (Object.keys(UNIT_SPECS) as UnitKey[]).map((k) => ({ key: k, name: UNIT_SPECS[k].name, created: made.some((i) => i.key === `unit:${k}`) })),
  };
}

/** Problems that must stop a load before anything is written. */
export async function seedPreflight(c: Ctx): Promise<string | null> {
  const supers = superAdminUsernames();
  for (const u of SEED_USERS) {
    const err = validateUsername(u.username);
    if (err) return `Seed username "${u.username}" is not valid: ${err}`;
    if (supers.includes(u.username)) return `Seed username "${u.username}" is on the SUPER_ADMIN_USERNAME list. Seed accounts are never super-admins.`;
  }
  const names = SEED_USERS.map((u) => u.username);
  const emails = SEED_USERS.map((u) => seedEmail(u.username));
  const clash = await db.select({ username: schema.users.username, email: schema.users.email }).from(schema.users)
    .where(or(inArray(schema.users.username, names), inArray(schema.users.email, emails)));
  const mine = clash.filter((x) => !c.has(`user:${x.username}`));
  if (mine.length) return `These usernames or emails are already used by other accounts: ${mine.map((m) => m.username).join(", ")}. The seed will not take them over.`;
  return null;
}

let running: Promise<unknown> | null = null;
const LOCK_KEY = "lock:running";
/** One job at a time, across the web app and the CLI: a row in seed_items that goes stale after 10 minutes. */
async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const busy = () => Object.assign(new Error("Another seed job is running. Please wait a moment."), { userFacing: true });
  if (running) throw busy();
  await db.delete(schema.seedItems).where(and(eq(schema.seedItems.key, LOCK_KEY), lt(schema.seedItems.createdAt, new Date(Date.now() - 600_000))));
  const got = await db.insert(schema.seedItems).values({ key: LOCK_KEY, kind: "lock", ref: String(process.pid) }).onConflictDoNothing().returning();
  if (!got.length) throw busy();
  const p = fn();
  running = p.catch(() => {});
  try { return await p; } finally { running = null; await db.delete(schema.seedItems).where(eq(schema.seedItems.key, LOCK_KEY)); }
}

export async function loadDemoSeed(actorId: string | null = null): Promise<SeedResult> {
  return withLock(async () => {
    const c = new Ctx(await loadItems());
    const problem = await seedPreflight(c);
    if (problem) throw Object.assign(new Error(problem), { userFacing: true });
    {
      const wasLoaded = !!c.has(MARKER);
      const U = await ensureUnits(c);
      await decorateUnits(c, U);
      const ids = await ensureUsers(c, U);
      await seedPages(c, U, ids);
      await seedPosts(c, U, ids);
      const eventIds = await seedEvents(c, U, ids);
      await seedAlbums(c, U, ids, eventIds);
      await seedPrayers(c, U, ids);
      await seedCarers(c, U);
      await seedRosaryDialect(c);
      await seedGroups(c, U, ids);
      if (!wasLoaded) await c.track(MARKER, "marker", "demo");
      await audit(actorId, wasLoaded ? "seed.reload" : "seed.load", { targetType: "seed", targetId: "demo" });
      return { ok: true as const, message: wasLoaded ? "The demo content was already loaded. Nothing was duplicated." : "Demo content loaded.", status: await demoSeedStatus() };
    }
  });
}

export async function removeDemoSeed(actorId: string | null = null): Promise<SeedResult> {
  return withLock(async () => {
    {
      const items = (await db.select().from(schema.seedItems)).filter((i) => i.kind !== "lock");
      if (!items.length) return { ok: true as const, message: "There is no demo content to remove.", status: await demoSeedStatus() };
      const kept: string[] = [];
      const ofKind = (k: string) => items.filter((i) => i.kind === k);
      const seedUserIds = ofKind("user").map((i) => i.ref);
      const filesToDelete = new Set<string>();
      const addFile = (k: string | null | undefined) => { if (k) filesToDelete.add(k); };
      const addPhotoKey = (prefix: string) => { for (const n of Object.keys(VARIANTS)) filesToDelete.add(`${prefix}-${n}.webp`); };
      for (const i of ofKind("file")) addFile(i.ref);
      for (const i of ofKind("files")) addPhotoKey(i.ref);

      // 1. Content the seed created, by id.
      const delIds = async (table: "comments" | "prayerRequests" | "posts" | "events" | "carers" | "albums", kind: string) => {
        const ids = ofKind(kind).map((i) => i.ref);
        if (ids.length) await db.delete(schema[table]).where(inArray(schema[table].id, ids));
      };
      await delIds("comments", "comment"); await delIds("prayerRequests", "prayer"); await delIds("posts", "post"); await delIds("events", "event"); await delIds("carers", "carer");
      // Albums: collect photo files first (photos go with the album).
      const albumIds = ofKind("album").map((i) => i.ref);
      if (albumIds.length) {
        for (const ph of await db.select({ key: schema.photos.key }).from(schema.photos).where(inArray(schema.photos.albumId, albumIds))) addPhotoKey(ph.key);
        await db.delete(schema.albums).where(inArray(schema.albums.id, albumIds));
      }

      // 2. Content that seed accounts added themselves afterwards (their posts, photos, comments, prayers, events).
      if (seedUserIds.length) {
        for (const ph of await db.select({ key: schema.photos.key, id: schema.photos.id }).from(schema.photos).where(inArray(schema.photos.uploadedBy, seedUserIds))) { addPhotoKey(ph.key); await db.delete(schema.photos).where(eq(schema.photos.id, ph.id)); }
        for (const post of await db.select({ id: schema.posts.id, cover: schema.posts.coverImage }).from(schema.posts).where(inArray(schema.posts.authorId, seedUserIds))) { addFile(post.cover); await db.delete(schema.posts).where(eq(schema.posts.id, post.id)); }
        await db.delete(schema.events).where(inArray(schema.events.createdBy, seedUserIds));
        for (const al of await db.select({ id: schema.albums.id }).from(schema.albums).where(inArray(schema.albums.createdBy, seedUserIds))) {
          for (const ph of await db.select({ key: schema.photos.key }).from(schema.photos).where(eq(schema.photos.albumId, al.id))) addPhotoKey(ph.key);
          await db.delete(schema.albums).where(eq(schema.albums.id, al.id));
        }
        await db.delete(schema.comments).where(inArray(schema.comments.authorId, seedUserIds));
        await db.delete(schema.prayerRequests).where(inArray(schema.prayerRequests.authorId, seedUserIds));
      }

      // 3. Pages: delete the ones the seed created; put back the text of ones it replaced (only if nobody has edited them since).
      for (const i of ofKind("page")) {
        const m = i.meta as { existed: boolean; prev?: { title: string; body: string; updatedBy: string | null }; applied?: { body: string } };
        const [cur] = await db.select().from(schema.pages).where(eq(schema.pages.id, i.ref));
        if (!cur) continue;
        if (!m.existed) { addFile(cur.image); await db.delete(schema.pages).where(eq(schema.pages.id, i.ref)); }
        else if (cur.body === m.applied?.body && m.prev) await db.update(schema.pages).set({ title: m.prev.title, body: m.prev.body, updatedBy: m.prev.updatedBy, updatedAt: new Date() }).where(eq(schema.pages.id, i.ref));
        else kept.push(`The page text of ${cur.kind} was edited after loading, so it was left as it is.`);
      }

      // 4. Pictures, covers and taglines the seed put on units that already existed.
      for (const i of ofKind("unit_edit")) {
        const m = i.meta as { created?: boolean; prev?: Record<string, string | null>; applied?: Record<string, string | null> };
        if (m.created || !m.applied) continue;
        const [u] = await db.select().from(schema.units).where(eq(schema.units.id, i.ref));
        if (!u) continue;
        const back: Record<string, string | null> = {};
        for (const [f, v] of Object.entries(m.applied)) if ((u as Record<string, unknown>)[f] === v) back[f] = m.prev?.[f] ?? null;
        if (Object.keys(back).length) await db.update(schema.units).set(back).where(eq(schema.units.id, u.id));
      }

      // 5. Rosary dialect (kept if someone has since added texts or recordings in it).
      for (const i of ofKind("rosary_language")) {
        const [t] = await db.select({ n: count() }).from(schema.rosaryTexts).where(eq(schema.rosaryTexts.language, i.ref));
        const [a] = await db.select({ n: count() }).from(schema.rosaryAudio).where(eq(schema.rosaryAudio.language, i.ref));
        if ((t?.n ?? 0) + (a?.n ?? 0) > 0) kept.push(`Rosary language ${i.ref} was kept because it now has texts or recordings.`);
        else await db.delete(schema.rosaryLanguages).where(eq(schema.rosaryLanguages.code, i.ref));
      }

      // 5b. Groups & chat: seed messages, anything seed accounts wrote since, and the seed's own groups (with all their files).
      {
        const msgIds = ofKind("group_message").map((i) => i.ref);
        const groupIds = ofKind("group").map((i) => i.ref);
        const conds = [];
        if (msgIds.length) conds.push(inArray(schema.groupMessages.id, msgIds));
        if (seedUserIds.length) conds.push(inArray(schema.groupMessages.authorId, seedUserIds));
        if (groupIds.length) conds.push(inArray(schema.groupMessages.groupId, groupIds));
        if (conds.length) {
          const doomed = await db.select({ id: schema.groupMessages.id, groupId: schema.groupMessages.groupId }).from(schema.groupMessages).where(or(...conds));
          const doomedIds = doomed.map((d) => d.id);
          if (doomedIds.length) {
            for (const f of await db.select({ key: schema.groupAttachments.key, thumb: schema.groupAttachments.thumbKey }).from(schema.groupAttachments).where(inArray(schema.groupAttachments.messageId, doomedIds))) { addFile(f.key); addFile(f.thumb); }
            // Replies to removed messages simply lose their quote.
            await db.update(schema.groupMessages).set({ replyToId: null }).where(inArray(schema.groupMessages.replyToId, doomedIds));
            await db.delete(schema.groupMessages).where(inArray(schema.groupMessages.id, doomedIds));
          }
          if (groupIds.length) await db.delete(schema.groups).where(inArray(schema.groups.id, groupIds));
          for (const gid of new Set(doomed.map((d) => d.groupId))) if (!groupIds.includes(gid)) await refreshLastMessage(gid);
        }
      }

      // 6. People: seed accounts (their sessions, memberships, admin posts and notifications go with them).
      if (seedUserIds.length) {
        await db.delete(schema.unitAdmins).where(inArray(schema.unitAdmins.userId, seedUserIds));
        await db.delete(schema.memberships).where(inArray(schema.memberships.userId, seedUserIds));
        await db.delete(schema.users).where(inArray(schema.users.id, seedUserIds));
      }

      // 7. Units the seed created, deepest first. Kept if someone else's unit or member now lives in them.
      const created = ofKind("unit");
      const units = created.length ? await db.select().from(schema.units).where(inArray(schema.units.id, created.map((i) => i.ref))) : [];
      const seedMadeUnitIds = new Set(units.map((u) => u.id));
      // Units made later by seed accounts under those units belong to the demo too.
      const extra = seedUserIds.length && units.length
        ? (await db.select().from(schema.units).where(and(inArray(schema.units.createdBy, seedUserIds), ne(schema.units.level, "national")))).filter((u) => units.some((r) => u.path.startsWith(r.path)))
        : [];
      for (const u of extra) seedMadeUnitIds.add(u.id);
      const all = [...units, ...extra].sort((a, b) => b.depth - a.depth);
      for (const u of all) {
        const kids = await db.select({ id: schema.units.id }).from(schema.units).where(eq(schema.units.parentId, u.id));
        const stray = kids.filter((k) => !seedMadeUnitIds.has(k.id));
        const [mem] = await db.select({ n: count() }).from(schema.memberships).where(eq(schema.memberships.unitId, u.id));
        if (stray.length || (mem?.n ?? 0) > 0) { kept.push(`${u.name} was kept because other units or members now belong to it.`); seedMadeUnitIds.delete(u.id); continue; }
        addFile(u.avatarImage); addFile(u.coverImage);
        for (const pg of await db.select({ image: schema.pages.image }).from(schema.pages).where(eq(schema.pages.unitId, u.id))) addFile(pg.image);
        for (const po of await db.select({ cover: schema.posts.coverImage }).from(schema.posts).where(eq(schema.posts.unitId, u.id))) addFile(po.cover);
        for (const ph of await db.select({ key: schema.photos.key }).from(schema.photos).where(eq(schema.photos.unitId, u.id))) addPhotoKey(ph.key);
        for (const ca of await db.select({ photo: schema.carers.photo }).from(schema.carers).where(eq(schema.carers.unitId, u.id))) addFile(ca.photo);
        for (const f of await db.select({ key: schema.groupAttachments.key, thumb: schema.groupAttachments.thumbKey }).from(schema.groupAttachments).innerJoin(schema.groups, eq(schema.groups.id, schema.groupAttachments.groupId)).where(eq(schema.groups.unitId, u.id))) { addFile(f.key); addFile(f.thumb); }
        await db.delete(schema.slugRedirects).where(eq(schema.slugRedirects.unitId, u.id));
        await db.delete(schema.units).where(eq(schema.units.id, u.id));
      }

      // 8. Files, then the tracking rows.
      for (const k of filesToDelete) await deleteObject(k).catch(() => {});
      // Forget everything except units that had to stay (they are still the seed's, so a later remove can finish the job).
      const still = (await db.select({ id: schema.units.id }).from(schema.units).where(inArray(schema.units.id, created.map((i) => i.ref).concat("00000000-0000-0000-0000-000000000000")))).map((r) => r.id);
      const keepRows = items.filter((i) => i.kind === "unit" && still.includes(i.ref)).map((i) => i.id);
      await db.delete(schema.seedItems).where(and(ne(schema.seedItems.kind, "lock"), keepRows.length ? notInArray(schema.seedItems.id, keepRows) : undefined));
      await audit(actorId, "seed.remove", { targetType: "seed", targetId: "demo", after: { kept } });
      return { ok: true as const, message: kept.length ? "Demo content removed, with a few exceptions." : "Demo content removed.", status: await demoSeedStatus(), kept };
    }
  });
}

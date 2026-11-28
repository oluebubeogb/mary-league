/** Group chat: loading messages for the client, sending (with attachments), pins, reactions. */
import { db, schema } from "@/db";
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import { cleanChat, excerpt, firstLink } from "@/lib/markdown";
import { putObject } from "@/lib/storage";
import { mediaUrl } from "@/lib/media-url";
import { enqueue } from "@/lib/queue";
import { detectKind, MAX_FILES, MIME, safeName, type FileKind } from "@/lib/chat-files";
import type { GroupMessage, LinkPreview } from "@/db/schema";

export const MAX_PINS = 3;
export const REACTIONS = ["🙏", "❤️", "👍", "😂", "🎉", "😮"] as const;

export type ChatAttachment = { id: string; kind: FileKind; name: string; size: number; url: string; thumb: string | null; width: number | null; height: number | null };
export type ChatMessage = {
  id: string; kind: "message" | "announcement"; html: string; /** Plain-text version (pinned bar, replies, copy). */ text: string; deleted: boolean; pinned: boolean; edited: boolean;
  author: { id: string; name: string; username: string; avatar: string | null } | null;
  createdAt: string; updatedAt: string;
  replyTo: { id: string; authorName: string; text: string } | null;
  attachments: ChatAttachment[];
  reactions: { emoji: string; count: number; mine: boolean; names: string[] }[];
  preview: (LinkPreview & { imageUrl: string | null }) | null;
};

async function hydrate(rows: GroupMessage[], viewerId: string): Promise<ChatMessage[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const replyIds = [...new Set(rows.map((r) => r.replyToId).filter(Boolean) as string[])];
  const replies = replyIds.length ? await db.select().from(schema.groupMessages).where(inArray(schema.groupMessages.id, replyIds)) : [];
  const authorIds = [...new Set([...rows, ...replies].map((r) => r.authorId).filter(Boolean) as string[])];
  const [authors, files, reacts] = await Promise.all([
    authorIds.length ? db.select({ id: schema.users.id, name: schema.users.displayName, username: schema.users.username, avatar: schema.users.avatarImage }).from(schema.users).where(inArray(schema.users.id, authorIds)) : [],
    db.select().from(schema.groupAttachments).where(inArray(schema.groupAttachments.messageId, ids)).orderBy(asc(schema.groupAttachments.createdAt)),
    db.select({ messageId: schema.groupReactions.messageId, userId: schema.groupReactions.userId, emoji: schema.groupReactions.emoji, name: schema.users.displayName })
      .from(schema.groupReactions).innerJoin(schema.users, eq(schema.users.id, schema.groupReactions.userId)).where(inArray(schema.groupReactions.messageId, ids)).orderBy(asc(schema.groupReactions.createdAt)),
  ]);
  const A = new Map(authors.map((a) => [a.id, a]));
  const R = new Map(replies.map((r) => [r.id, r]));
  return rows.map((m) => {
    const a = m.authorId ? A.get(m.authorId) : undefined;
    const rep = m.replyToId ? R.get(m.replyToId) : undefined;
    const rx = new Map<string, { emoji: string; count: number; mine: boolean; names: string[] }>();
    for (const r of reacts.filter((x) => x.messageId === m.id)) {
      const e = rx.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false, names: [] };
      e.count++; if (r.userId === viewerId) e.mine = true; if (e.names.length < 8) e.names.push(r.name.split(/\s+/)[0]);
      rx.set(r.emoji, e);
    }
    const deleted = !!m.deletedAt;
    return {
      id: m.id, kind: m.kind as ChatMessage["kind"], html: deleted ? "" : m.body, text: deleted ? "" : excerpt(m.body, 2000), deleted, pinned: !!m.pinnedAt && !deleted, edited: !!m.editedAt,
      author: a ? { id: a.id, name: a.name, username: a.username, avatar: a.avatar } : null,
      createdAt: m.createdAt.toISOString(), updatedAt: m.updatedAt.toISOString(),
      replyTo: rep ? { id: rep.id, authorName: (rep.authorId && A.get(rep.authorId)?.name) || "Someone", text: rep.deletedAt ? "Message deleted" : excerpt(rep.body, 120) || "📎 Attachment" } : null,
      attachments: deleted ? [] : files.filter((f) => f.messageId === m.id).map((f) => ({ id: f.id, kind: f.kind as FileKind, name: f.name, size: f.size, url: mediaUrl(f.key)!, thumb: mediaUrl(f.thumbKey), width: f.width, height: f.height })),
      reactions: deleted ? [] : [...rx.values()],
      preview: !deleted && m.linkPreview ? { ...m.linkPreview, imageUrl: mediaUrl(m.linkPreview.image ?? null) } : null,
    };
  });
}

/** Newest page (or older than `before`), oldest first. */
export async function loadPage(groupId: string, viewerId: string, before?: Date, limit = 40) {
  const rows = await db.select().from(schema.groupMessages)
    .where(and(eq(schema.groupMessages.groupId, groupId), before ? lt(schema.groupMessages.createdAt, before) : undefined))
    .orderBy(desc(schema.groupMessages.createdAt)).limit(limit + 1);
  const more = rows.length > limit;
  return { messages: await hydrate(rows.slice(0, limit).reverse(), viewerId), more };
}
/** Everything created or changed since a moment (for polling). */
export async function loadChanges(groupId: string, viewerId: string, since: Date) {
  const rows = await db.select().from(schema.groupMessages).where(and(eq(schema.groupMessages.groupId, groupId), gt(schema.groupMessages.updatedAt, since)))
    .orderBy(asc(schema.groupMessages.createdAt)).limit(200);
  return hydrate(rows, viewerId);
}
export async function loadPinned(groupId: string, viewerId: string) {
  const rows = await db.select().from(schema.groupMessages).where(and(eq(schema.groupMessages.groupId, groupId), isNotNull(schema.groupMessages.pinnedAt), isNull(schema.groupMessages.deletedAt)))
    .orderBy(desc(schema.groupMessages.pinnedAt)).limit(MAX_PINS);
  return hydrate(rows, viewerId);
}
export async function hydrateOne(id: string, viewerId: string) {
  const [m] = await db.select().from(schema.groupMessages).where(eq(schema.groupMessages.id, id));
  return m ? (await hydrate([m], viewerId))[0] : null;
}

const run = promisify(execFile);
async function pdfThumb(buf: Buffer): Promise<Buffer | null> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mlg-pdf-"));
  try {
    await fs.writeFile(path.join(dir, "in.pdf"), buf);
    await run("pdftoppm", ["-f", "1", "-l", "1", "-png", "-scale-to", "720", "-singlefile", path.join(dir, "in.pdf"), path.join(dir, "out")], { timeout: 15_000 });
    const sharp = (await import("sharp")).default;
    return await sharp(await fs.readFile(path.join(dir, "out.png"))).flatten({ background: "#ffffff" }).webp({ quality: 78 }).toBuffer();
  } catch { return null; } finally { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

export type Upload = { name: string; buf: Buffer };
type Stored = { key: string; thumbKey: string | null; name: string; mime: string; size: number; kind: FileKind; width: number | null; height: number | null };

/** Check every file first (all or nothing), then store them. */
export async function storeFiles(groupId: string, files: Upload[]): Promise<{ ok: true; files: Stored[] } | { ok: false; error: string }> {
  if (files.length > MAX_FILES) return { ok: false, error: `You can attach up to ${MAX_FILES} files at a time.` };
  const checked: { f: Upload; kind: FileKind }[] = [];
  for (const f of files) {
    const k = detectKind(f.name, f.buf);
    if ("error" in k) return { ok: false, error: k.error };
    checked.push({ f, kind: k.kind });
  }
  const out: Stored[] = [];
  const sharp = (await import("sharp")).default;
  for (const { f, kind } of checked) {
    const id = crypto.randomUUID();
    const base = `groups/${groupId}/${id}`;
    const name = safeName(f.name);
    if (kind === "image") {
      let img; let thumb;
      try {
        const anim = /\.gif$/i.test(f.name);
        img = await sharp(f.buf, { animated: anim, limitInputPixels: 60_000_000 }).rotate().resize(2048, 2048, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
        thumb = await sharp(f.buf, { limitInputPixels: 60_000_000 }).rotate().resize(640, 640, { fit: "inside", withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
      } catch { return { ok: false, error: `${name} couldn’t be read as a picture.` }; }
      await putObject(`${base}.webp`, img.data, "image/webp");
      await putObject(`${base}-t.webp`, thumb, "image/webp");
      out.push({ key: `${base}.webp`, thumbKey: `${base}-t.webp`, name: name.replace(/\.[a-z0-9]+$/i, "") + ".webp", mime: "image/webp", size: img.data.length, kind, width: img.info.width, height: img.info.pageHeight ?? img.info.height });
    } else {
      const ext = kind === "pdf" ? "pdf" : kind;
      await putObject(`${base}.${ext}`, f.buf, MIME[kind]);
      let thumbKey: string | null = null;
      if (kind === "pdf") {
        const t = await pdfThumb(f.buf);
        if (t) { thumbKey = `${base}-t.webp`; await putObject(thumbKey, t, "image/webp"); }
      }
      out.push({ key: `${base}.${ext}`, thumbKey, name, mime: MIME[kind], size: f.buf.length, kind, width: null, height: null });
    }
  }
  return { ok: true, files: out };
}

export async function createMessage(o: { groupId: string; authorId: string; kind: "message" | "announcement"; body: string; replyToId?: string | null; files: Stored[] }) {
  const body = cleanChat(o.body);
  let replyToId: string | null = null;
  if (o.replyToId) {
    const [r] = await db.select({ id: schema.groupMessages.id }).from(schema.groupMessages).where(and(eq(schema.groupMessages.id, o.replyToId), eq(schema.groupMessages.groupId, o.groupId)));
    replyToId = r?.id ?? null;
  }
  const now = new Date();
  const msg = await db.transaction(async (tx) => {
    const [m] = await tx.insert(schema.groupMessages).values({ groupId: o.groupId, authorId: o.authorId, kind: o.kind, body, replyToId, createdAt: now, updatedAt: now }).returning();
    if (o.files.length) await tx.insert(schema.groupAttachments).values(o.files.map((f) => ({ ...f, messageId: m.id, groupId: o.groupId })));
    await tx.update(schema.groups).set({ lastMessageAt: now }).where(eq(schema.groups.id, o.groupId));
    await tx.insert(schema.groupReads).values({ groupId: o.groupId, userId: o.authorId, lastReadAt: now }).onConflictDoUpdate({ target: [schema.groupReads.groupId, schema.groupReads.userId], set: { lastReadAt: now } });
    return m;
  });
  const link = firstLink(body);
  if (link) await enqueue("chat.linkPreview", { messageId: msg.id, url: link }).catch(() => {});
  if (o.kind === "announcement") await enqueue("chat.announce", { messageId: msg.id }).catch(() => {});
  return msg;
}

/** Worker job: attach a link preview (cached per URL for a week, failures for a day). */
export async function attachLinkPreview(messageId: string, url: string) {
  const [c] = await db.select().from(schema.linkPreviews).where(eq(schema.linkPreviews.url, url));
  let data: LinkPreview | null = null;
  const fresh = c && Date.now() - c.fetchedAt.getTime() < (c.ok ? 7 : 1) * 86_400_000;
  if (fresh) data = c.ok ? c.data : null;
  else {
    const { fetchPreview } = await import("@/lib/link-preview");
    data = await fetchPreview(url).catch(() => null);
    await db.insert(schema.linkPreviews).values({ url, ok: !!data, data, fetchedAt: new Date() }).onConflictDoUpdate({ target: schema.linkPreviews.url, set: { ok: !!data, data, fetchedAt: new Date() } });
  }
  if (data) await db.update(schema.groupMessages).set({ linkPreview: data, updatedAt: new Date() }).where(eq(schema.groupMessages.id, messageId));
  return { ok: !!data };
}

export async function toggleReaction(messageId: string, userId: string, emoji: string) {
  if (!(REACTIONS as readonly string[]).includes(emoji)) return false;
  const del = await db.delete(schema.groupReactions).where(and(eq(schema.groupReactions.messageId, messageId), eq(schema.groupReactions.userId, userId), eq(schema.groupReactions.emoji, emoji))).returning();
  if (!del.length) await db.insert(schema.groupReactions).values({ messageId, userId, emoji }).onConflictDoNothing();
  await db.update(schema.groupMessages).set({ updatedAt: new Date() }).where(eq(schema.groupMessages.id, messageId));
  return true;
}

/** Pin or unpin. Pinning a fourth message is refused (unpin one first). */
export async function setPinned(groupId: string, messageId: string, userId: string, pin: boolean): Promise<{ ok: boolean; error?: string }> {
  if (pin) {
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.groupMessages).where(and(eq(schema.groupMessages.groupId, groupId), isNotNull(schema.groupMessages.pinnedAt), isNull(schema.groupMessages.deletedAt)));
    if (n >= MAX_PINS) return { ok: false, error: `Up to ${MAX_PINS} messages can be pinned. Unpin one first.` };
  }
  await db.update(schema.groupMessages).set({ pinnedAt: pin ? new Date() : null, pinnedBy: pin ? userId : null, updatedAt: new Date() })
    .where(and(eq(schema.groupMessages.id, messageId), eq(schema.groupMessages.groupId, groupId), isNull(schema.groupMessages.deletedAt)));
  return { ok: true };
}

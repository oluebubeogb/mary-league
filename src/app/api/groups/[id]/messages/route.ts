import { groupCtx, json } from "@/lib/group-api";
import { createMessage, hydrateOne, loadChanges, loadPage, loadPinned, storeFiles, type Upload } from "@/lib/chat";
import { markRead } from "@/lib/groups";
import { rateLimit } from "@/lib/ratelimit";
import { cleanChat } from "@/lib/markdown";
import { MAX_FILE_MB, MAX_FILES } from "@/lib/chat-files";

export const dynamic = "force-dynamic";

/** ?since=<iso> → changes since then (polling); ?before=<iso> → older page; neither → newest page. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await groupCtx(req, id);
  if (ctx instanceof Response) return ctx;
  const sp = new URL(req.url).searchParams;
  const now = new Date();
  const since = sp.get("since"), before = sp.get("before");
  if (since) {
    const d = new Date(since);
    if (isNaN(+d)) return json({ error: "Bad since" }, 400);
    const messages = await loadChanges(id, ctx.v.id, d);
    const pinned = messages.length ? await loadPinned(id, ctx.v.id) : null;
    if (messages.length && sp.get("read") === "1") await markRead(ctx.v.id, id);
    return json({ messages, pinned, serverTime: now.toISOString() });
  }
  const page = await loadPage(id, ctx.v.id, before ? new Date(before) : undefined);
  return json({ ...page, pinned: before ? null : await loadPinned(id, ctx.v.id), serverTime: now.toISOString() });
}

/** Send a message: multipart form with body (HTML), kind, replyTo and files. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await groupCtx(req, id, { write: true });
  if (ctx instanceof Response) return ctx;
  if (!(await rateLimit(`chat:${ctx.v.id}`, 30, 60))) return json({ error: "You’re sending messages very fast. Wait a moment." }, 429);
  const len = Number(req.headers.get("content-length") || 0);
  if (len > (MAX_FILE_MB * MAX_FILES + 1) * 1024 * 1024) return json({ error: "Those files are too large together." }, 413);
  let fd: FormData;
  try { fd = await req.formData(); } catch { return json({ error: "Couldn’t read the message." }, 400); }
  const kind = fd.get("kind") === "announcement" ? "announcement" : "message";
  if (kind === "announcement" && !ctx.a.isAdmin) return json({ error: "Only group admins can post announcements." }, 403);
  const body = String(fd.get("body") ?? "");
  const uploads: Upload[] = [];
  for (const f of fd.getAll("files")) {
    if (typeof f === "string" || !f.size) continue;
    if (f.size > MAX_FILE_MB * 1024 * 1024) return json({ error: `${f.name} is larger than ${MAX_FILE_MB} MB.` }, 413);
    uploads.push({ name: f.name || "file", buf: Buffer.from(await f.arrayBuffer()) });
  }
  if (!cleanChat(body) && !uploads.length) return json({ error: "Write a message or attach a file." }, 400);
  const stored = await storeFiles(id, uploads);
  if (!stored.ok) return json({ error: stored.error }, 415);
  const m = await createMessage({ groupId: id, authorId: ctx.v.id, kind, body, replyToId: String(fd.get("replyTo") ?? "") || null, files: stored.files });
  return json({ message: await hydrateOne(m.id, ctx.v.id) }, 201);
}

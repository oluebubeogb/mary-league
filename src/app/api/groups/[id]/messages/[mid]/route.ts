import { db, schema } from "@/db";
import { and, eq } from "drizzle-orm";
import { groupCtx, json } from "@/lib/group-api";
import { hydrateOne, loadPinned, setPinned, toggleReaction } from "@/lib/chat";
import { cleanChat } from "@/lib/markdown";
import { deleteObject } from "@/lib/storage";
import { audit } from "@/lib/audit";

async function message(groupId: string, mid: string) {
  if (!/^[0-9a-f-]{36}$/i.test(mid)) return null;
  const [m] = await db.select().from(schema.groupMessages).where(and(eq(schema.groupMessages.id, mid), eq(schema.groupMessages.groupId, groupId)));
  return m ?? null;
}

/** { action: "react", emoji } | { action: "pin" | "unpin" } | { action: "edit", body } */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string; mid: string }> }) {
  const { id, mid } = await params;
  const ctx = await groupCtx(req, id, { write: true });
  if (ctx instanceof Response) return ctx;
  const m = await message(id, mid);
  if (!m || m.deletedAt) return json({ error: "Message not found." }, 404);
  const b = (await req.json().catch(() => ({}))) as { action?: string; emoji?: string; body?: string };
  if (b.action === "react") {
    if (!(await toggleReaction(mid, ctx.v.id, String(b.emoji ?? "")))) return json({ error: "Unknown reaction." }, 400);
  } else if (b.action === "pin" || b.action === "unpin") {
    if (!ctx.a.isAdmin) return json({ error: "Only group admins can pin messages." }, 403);
    const r = await setPinned(id, mid, ctx.v.id, b.action === "pin");
    if (!r.ok) return json({ error: r.error }, 409);
  } else if (b.action === "edit") {
    if (m.authorId !== ctx.v.id) return json({ error: "You can only edit your own messages." }, 403);
    const body = cleanChat(b.body);
    if (!body) return json({ error: "A message can’t be empty." }, 400);
    await db.update(schema.groupMessages).set({ body, editedAt: new Date(), updatedAt: new Date() }).where(eq(schema.groupMessages.id, mid));
  } else return json({ error: "Unknown action." }, 400);
  return json({ message: await hydrateOne(mid, ctx.v.id), pinned: await loadPinned(id, ctx.v.id) });
}

/** Authors can delete their own messages; group admins can delete any. Files are removed from storage. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string; mid: string }> }) {
  const { id, mid } = await params;
  const ctx = await groupCtx(req, id, { write: true });
  if (ctx instanceof Response) return ctx;
  const m = await message(id, mid);
  if (!m || m.deletedAt) return json({ error: "Message not found." }, 404);
  if (m.authorId !== ctx.v.id && !ctx.a.isAdmin) return json({ error: "You can only delete your own messages." }, 403);
  const files = await db.select().from(schema.groupAttachments).where(eq(schema.groupAttachments.messageId, mid));
  await db.transaction(async (tx) => {
    await tx.update(schema.groupMessages).set({ deletedAt: new Date(), updatedAt: new Date(), body: "", linkPreview: null, pinnedAt: null, pinnedBy: null }).where(eq(schema.groupMessages.id, mid));
    await tx.delete(schema.groupAttachments).where(eq(schema.groupAttachments.messageId, mid));
    await tx.delete(schema.groupReactions).where(eq(schema.groupReactions.messageId, mid));
  });
  for (const f of files) { await deleteObject(f.key).catch(() => {}); if (f.thumbKey) await deleteObject(f.thumbKey).catch(() => {}); }
  if (m.authorId !== ctx.v.id) await audit(ctx.v.id, "group.message.delete", { unitId: ctx.g.unitId, targetType: "group_message", targetId: mid });
  return json({ message: await hydrateOne(mid, ctx.v.id), pinned: await loadPinned(id, ctx.v.id) });
}

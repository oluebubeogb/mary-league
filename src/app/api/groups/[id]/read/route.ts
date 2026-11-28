import { groupCtx, json, sameOrigin } from "@/lib/group-api";
import { markRead } from "@/lib/groups";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
  const { id } = await params;
  const ctx = await groupCtx(req, id);
  if (ctx instanceof Response) return ctx;
  await markRead(ctx.v.id, id);
  return json({ ok: true });
}

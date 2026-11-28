import { NextResponse } from "next/server";
import { getViewer, type Viewer } from "@/lib/auth";
import { accessFor, getGroup, type Access, type GroupRow } from "@/lib/groups";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** Same-origin check for state-changing requests (cookies are SameSite=Lax too). */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try { return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host")); } catch { return false; }
}

export async function groupCtx(req: Request, id: string, opts: { write?: boolean } = {}): Promise<{ v: Viewer; g: GroupRow; a: Access } | Response> {
  if (opts.write && !sameOrigin(req)) return json({ error: "Bad origin" }, 403);
  const v = await getViewer();
  if (!v) return json({ error: "Please sign in." }, 401);
  const g = await getGroup(id);
  if (!g) return json({ error: "Group not found." }, 404);
  const a = await accessFor(v, g);
  if (!a.canRead) return json({ error: "You’re not in this group." }, 403);
  if (opts.write && (!a.canPost || v.status !== "verified")) return json({ error: g.archivedAt ? "This group is archived." : "You can’t post here yet." }, 403);
  return { v, g, a };
}

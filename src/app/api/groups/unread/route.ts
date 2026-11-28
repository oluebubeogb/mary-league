import { getViewer } from "@/lib/auth";
import { myGroups, unreadCounts } from "@/lib/groups";
import { json } from "@/lib/group-api";

export const dynamic = "force-dynamic";

/** Unread counts for the viewer's groups (nav badge and the groups list). */
export async function GET() {
  const v = await getViewer();
  if (!v) return json({ total: 0, groups: {} });
  const gs = await myGroups(v);
  const groups = await unreadCounts(v.id, gs.map((g) => g.id));
  return json({ total: Object.values(groups).reduce((a, b) => a + b, 0), groups });
}

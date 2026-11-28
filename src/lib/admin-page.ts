import { redirect } from "next/navigation";
import { getViewer, type Viewer } from "./auth";
import { isAdminAnywhere } from "./permissions";

/**
 * For admin pages. Layouts and pages render in parallel in this Next.js version, so every admin
 * page must check the viewer itself instead of trusting the layout's redirect. Signed-out people are
 * sent to sign in; signed-in non-admins get null (the layout shows a friendly "admins only" card).
 */
export async function requireAdminViewer(next = "/admin"): Promise<Viewer | null> {
  const v = await getViewer();
  if (!v) redirect(`/login?next=${encodeURIComponent(next)}`);
  return isAdminAnywhere(v) ? v : null;
}

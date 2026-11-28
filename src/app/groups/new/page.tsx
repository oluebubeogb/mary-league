import Link from "next/link";
import { redirect } from "next/navigation";
import { asc, or, like } from "drizzle-orm";
import { ArrowLeft, Users } from "lucide-react";
import { db, schema } from "@/db";
import { getViewer } from "@/lib/auth";
import { ActionForm } from "@/components/ActionForm";
import { createGroupAction } from "@/app/actions/groups";
import { NameSuggest } from "@/components/groups/NameSuggest";

export const metadata = { title: "New group" };
export const dynamic = "force-dynamic";

export default async function NewGroup({ searchParams }: { searchParams: Promise<{ unit?: string }> }) {
  const v = await getViewer();
  if (!v) redirect("/login?next=/groups/new");
  if (!v.isSuperAdmin && !v.adminPaths.length) redirect("/groups");
  const units = await db.select({ id: schema.units.id, name: schema.units.name, depth: schema.units.depth, level: schema.units.level }).from(schema.units)
    .where(v.isSuperAdmin ? undefined : or(...v.adminPaths.map((p) => like(schema.units.path, `${p}%`)))).orderBy(asc(schema.units.path));
  const minDepth = Math.min(...units.map((u) => u.depth));
  const sp = await searchParams;
  const pre = units.find((u) => u.id === sp.unit)?.id ?? units[0]?.id;
  return (
    <div className="container-page max-w-xl py-6 sm:py-10">
      <Link href="/groups" className="link-arrow text-sm font-semibold"><ArrowLeft aria-hidden="true" />Groups</Link>
      <h1 className="section-title mt-3 icon-title"><span className="icon-bubble" aria-hidden="true"><Users /></span>New group</h1>
      <p className="mt-2 text-navy/70">For a choir, the executives, a camp or a project. Pick the unit it belongs to; that unit’s admins (and admins above) can always manage it. You’ll be the group’s first admin.</p>
      <div className="card mt-6 p-5 sm:p-6">
        <ActionForm action={createGroupAction} submit="Create group" pendingText="Creating…">
          <div>
            <label className="label" htmlFor="unitId">Belongs to</label>
            <select id="unitId" name="unitId" defaultValue={pre} className="input" required>
              {units.map((u) => <option key={u.id} value={u.id}>{"\u2002".repeat(u.depth - minDepth)}{u.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="name">Group name</label>
            <input id="name" name="name" required minLength={3} maxLength={80} className="input" placeholder="e.g. Diocesan Choir" />
            <NameSuggest target="name" items={[{ label: "Choir", icon: "music" }, { label: "Executives", icon: "crown" }, { label: `Youth Camp ${new Date().getFullYear()}`, icon: "tent" }, { label: "Charity Outreach", icon: "heart" }]} />
          </div>
          <div>
            <label className="label" htmlFor="description">What is it for? <span className="font-normal muted">(optional)</span></label>
            <textarea id="description" name="description" rows={3} maxLength={500} className="input" placeholder="Rehearsal times, who should join, what we share here…" />
          </div>
        </ActionForm>
      </div>
    </div>
  );
}

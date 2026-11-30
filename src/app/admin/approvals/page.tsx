import { requireAdminViewer } from "@/lib/admin-page";
import { db, schema } from "@/db";
import { and, asc, eq, inArray, like } from "drizzle-orm";
import { subtreeCond } from "@/lib/admin-scope";
import { decideMembershipAction } from "@/app/actions/community";
import { resolveApprover, routingLabel } from "@/lib/approval";
import { chainFor } from "@/lib/memberships";
import { timeAgo } from "@/lib/format";
import { isMinor } from "@/lib/permissions";
import { UserRoundCheck } from "lucide-react";
import { PageHeading } from "@/components/ui/PageHeading";

export default async function Approvals() {
  const v = await requireAdminViewer("/admin/approvals"); if (!v) return null;
  const rows = await db.select({ m: schema.memberships, unit: schema.units, user: { id: schema.users.id, displayName: schema.users.displayName, username: schema.users.username, birthYear: schema.users.birthYear } })
    .from(schema.memberships).innerJoin(schema.units, eq(schema.units.id, schema.memberships.unitId)).innerJoin(schema.users, eq(schema.users.id, schema.memberships.userId))
    .where(and(eq(schema.memberships.status, "pending"), subtreeCond(v))).orderBy(asc(schema.memberships.createdAt)).limit(200);
  const enriched = await Promise.all(rows.map(async (r) => {
    const route = resolveApprover(await chainFor(r.unit.path), r.m.createdAt);
    const parishes = r.unit.level === "diocese" ? await db.select({ id: schema.units.id, name: schema.units.name }).from(schema.units).where(and(like(schema.units.path, `${r.unit.path}%`), inArray(schema.units.level, ["parish", "station"]))).orderBy(asc(schema.units.name)) : [];
    return { ...r, route, mine: v.adminUnitIds.includes(route.unitId) || (v.isSuperAdmin && route.reason === "nobody"), parishes };
  }));
  enriched.sort((a, b) => Number(b.mine) - Number(a.mine));
  return (
    <div>
      <PageHeading icon={<UserRoundCheck />}>Membership approvals</PageHeading>
      <p className="mt-1 text-sm muted">Requests go to the parish admins first. If a parish has no admin, or nobody acts in 7 days, they move up a level. You can approve anything in your area at any time.</p>
      {enriched.length ? (
        <ul className="mt-6 space-y-3">
          {enriched.map(({ m, unit, user, route, mine, parishes }) => (
            <li key={m.id} className={`card p-4 ${mine ? "border-marian" : ""}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{user.displayName}</span><span className="text-sm muted">@{user.username}</span>
                {isMinor(user.birthYear) && <span className="chip">Under 18</span>}
                {mine && <span className="chip-gold">Waiting for you</span>}
                <span className="ml-auto text-xs muted">{timeAgo(m.createdAt)}</span>
              </div>
              <p className="mt-1 text-sm">Wants to join <strong>{unit.name}</strong>{m.requestedParishName ? <> (her parish isn&apos;t listed: &ldquo;{m.requestedParishName}&rdquo;)</> : null}{m.isPrimary ? " as her primary parish" : ""}.</p>
              <p className="text-xs muted">{routingLabel(route)}</p>
              <form action={decideMembershipAction} className="mt-3 flex flex-wrap items-center gap-2">
                <input type="hidden" name="membershipId" value={m.id} />
                {parishes.length > 0 && (
                  <select name="linkUnitId" className="input w-auto py-1.5 text-sm" aria-label="Link to parish" defaultValue=""><option value="">Keep at diocese for now</option>{parishes.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                )}
                <button name="decision" value="approve" className="btn-primary btn-sm">Approve</button>
                <button name="decision" value="reject" className="btn-danger btn-sm">Decline</button>
              </form>
            </li>
          ))}
        </ul>
      ) : <p className="mt-6 rounded-2xl bg-mist p-6 text-center muted">No one is waiting. 🎉</p>}
    </div>
  );
}

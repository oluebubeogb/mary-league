import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { sql, eq, and, asc } from "drizzle-orm";
import { ArrowLeft, MessagesSquare, Users, ShieldCheck, UserPlus, Clock, Check, X, Archive, Trash2, LogOut, PenLine, Lock, Sparkles, Shield, UserMinus } from "lucide-react";
import { db, schema } from "@/db";
import { getViewer } from "@/lib/auth";
import { accessFor, getGroup, groupName, memberCounts, subtreePeople } from "@/lib/groups";
import { canManageUnit } from "@/lib/permissions";
import { getChain, urlFromChain } from "@/lib/units";
import { GroupAvatar } from "@/components/groups/GroupAvatar";
import { UserAvatar } from "@/components/ui/Avatar";
import { ActionForm } from "@/components/ActionForm";
import { AutoRefresh } from "@/components/groups/AutoRefresh";
import { timeAgo } from "@/lib/format";
import {
  addMemberAction, archiveGroupAction, cancelRequestAction, decideRequestAction, deleteGroupAction, leaveGroupAction,
  removeMemberAction, requestJoinAction, setMemberRoleAction, updateGroupAction,
} from "@/app/actions/groups";

export const dynamic = "force-dynamic";
export const metadata = { title: "Group info" };

type Person = { id: string; name: string; username: string; avatar: string | null; role?: string; unitName?: string };

export default async function GroupInfo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const { id } = await params;
  const v = await getViewer();
  if (!v) redirect(`/login?next=/groups/${id}/info`);
  const g = await getGroup(id);
  if (!g) notFound();
  const a = await accessFor(v, g);
  const sp = await searchParams;
  const name = groupName(g, g.unit);
  const count = (await memberCounts([g]))[g.id];
  const unitHref = urlFromChain(await getChain(g.unit));

  let members: Person[] = [];
  let requests: (Person & { note: string | null; at: Date })[] = [];
  if (g.kind === "custom") {
    const rows = await db.select({ id: schema.users.id, name: schema.users.displayName, username: schema.users.username, avatar: schema.users.avatarImage, role: schema.groupMembers.role, status: schema.groupMembers.status, note: schema.groupMembers.note, at: schema.groupMembers.createdAt })
      .from(schema.groupMembers).innerJoin(schema.users, eq(schema.users.id, schema.groupMembers.userId)).where(eq(schema.groupMembers.groupId, g.id)).orderBy(asc(schema.users.displayName));
    members = rows.filter((r) => r.status === "active").sort((x, y) => (x.role === y.role ? 0 : x.role === "admin" ? -1 : 1));
    requests = rows.filter((r) => r.status === "pending");
  } else if (a.canRead) {
    const rows = await db.execute(sql`select distinct on (u.id) u.id, u.display_name as name, u.username, u.avatar_image as avatar, p.unit_name
      from ${subtreePeople(g.unit.path)} p join ${schema.users} u on u.id = p.user_id order by u.id, p.pri limit 300`);
    members = (rows as unknown as { id: string; name: string; username: string; avatar: string | null; unit_name: string }[]).map((r) => ({ id: r.id, name: r.name, username: r.username, avatar: r.avatar, unitName: r.unit_name })).sort((x, y) => x.name.localeCompare(y.name));
  }
  const unitAdmins = g.kind === "unit" ? await db.select({ id: schema.users.id }).from(schema.unitAdmins).innerJoin(schema.users, eq(schema.users.id, schema.unitAdmins.userId)).where(and(eq(schema.unitAdmins.unitId, g.unitId))) : [];
  const adminSet = new Set(unitAdmins.map((u) => u.id));
  const manager = canManageUnit(v, g.unit);
  const visibleMembers = a.canRead || a.isAdmin ? members : [];

  return (
    <div className="container-page max-w-2xl py-6 sm:py-10">
      {a.isAdmin && requests.length > 0 && <AutoRefresh ms={30000} />}
      <Link href={a.canRead ? `/groups/${g.id}` : "/groups?tab=discover"} className="link-arrow text-sm font-semibold"><ArrowLeft aria-hidden="true" />{a.canRead ? "Back to the chat" : "Discover groups"}</Link>

      {sp.created && <p role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800"><Sparkles className="h-4 w-4" aria-hidden="true" />Group created. Add members below, then say hello in the chat.</p>}

      <section className="card mt-4 overflow-hidden">
        <div className="group-hero"><GroupAvatar group={g} unit={g.unit} size={88} /></div>
        <div className="px-5 pb-6 pt-3 text-center sm:px-8">
          <h1 className="font-serif text-2xl font-semibold" data-testid="group-name">{name}</h1>
          <p className="mt-1 text-sm muted">
            {g.kind === "unit" ? <>The group for everyone in <Link href={unitHref}>{g.unit.name}</Link></> : <>A group in <Link href={unitHref}>{g.unit.name}</Link></>} · {count} member{count === 1 ? "" : "s"}
          </p>
          {g.archivedAt && <p className="mt-2"><span className="chip-warn"><Archive className="h-3.5 w-3.5" aria-hidden="true" />Archived</span></p>}
          {g.description && <p className="mx-auto mt-3 max-w-md whitespace-pre-line text-navy/75">{g.description}</p>}
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {a.canRead && <Link href={`/groups/${g.id}`} className="btn-primary"><MessagesSquare className="h-4 w-4" aria-hidden="true" />Open chat</Link>}
            {!a.canRead && g.kind === "unit" && <Link href={unitHref} className="btn-primary"><Users className="h-4 w-4" aria-hidden="true" />Join {g.unit.name}</Link>}
            {!a.canRead && g.kind === "custom" && a.status === "pending" && (
              <ActionForm action={cancelRequestAction} submit={null} className="flex flex-wrap items-center justify-center gap-2">
                <input type="hidden" name="groupId" value={g.id} />
                <span className="chip-warn"><Clock className="h-3.5 w-3.5" aria-hidden="true" />Request waiting</span>
                <button className="btn-ghost btn-sm">Withdraw</button>
              </ActionForm>
            )}
            {!a.canRead && g.kind === "custom" && a.status !== "pending" && v.status === "verified" && (
              <ActionForm action={requestJoinAction} submit={<><UserPlus className="h-4 w-4" aria-hidden="true" />Ask to join</>} className="grid w-full max-w-sm gap-2 text-left" pendingText="Sending…">
                <input type="hidden" name="groupId" value={g.id} />
                <label className="label" htmlFor="note">A note for the admins (optional)</label>
                <textarea id="note" name="note" maxLength={300} rows={2} className="input" placeholder="E.g. I sing alto at St Theresa’s" />
              </ActionForm>
            )}
          </div>
        </div>
      </section>

      {a.isAdmin && g.kind === "custom" && (
        <section id="requests" className="card mt-5 p-5 sm:p-6">
          <h2 className="icon-title text-lg"><span className="icon-bubble" aria-hidden="true"><Clock /></span>Requests to join{requests.length > 0 && <span className="unread-badge">{requests.length}</span>}</h2>
          {requests.length === 0 ? <p className="mt-3 text-sm muted">No requests waiting.</p> : (
            <ul className="mt-3 divide-y divide-sky/40" data-testid="requests">
              {requests.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                  <UserAvatar src={r.avatar} name={r.name} size={40} />
                  <div className="min-w-0 flex-1"><p className="font-semibold">{r.name} <span className="text-sm font-normal muted">@{r.username}</span></p><p className="text-xs muted">Asked {timeAgo(r.at)}</p>{r.note && <p className="mt-1 rounded-lg bg-mist px-2.5 py-1.5 text-sm">“{r.note}”</p>}</div>
                  <div className="flex gap-2">
                    <ActionForm action={decideRequestAction} submit={null} className="contents"><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="userId" value={r.id} /><input type="hidden" name="decision" value="approve" /><button className="btn-primary btn-sm" data-testid="approve-request"><Check className="h-4 w-4" aria-hidden="true" />Approve</button></ActionForm>
                    <ActionForm action={decideRequestAction} submit={null} className="contents"><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="userId" value={r.id} /><input type="hidden" name="decision" value="decline" /><button className="btn-ghost btn-sm" data-testid="decline-request"><X className="h-4 w-4" aria-hidden="true" />Decline</button></ActionForm>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {a.isAdmin && g.kind === "custom" && !g.archivedAt && (
        <section className="card mt-5 p-5 sm:p-6">
          <h2 className="icon-title text-lg"><span className="icon-bubble" aria-hidden="true"><UserPlus /></span>Add a member</h2>
          <ActionForm action={addMemberAction} submit="Add" className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end" resetOnSuccess pendingText="Adding…">
            <input type="hidden" name="groupId" value={g.id} />
            <div><label className="label" htmlFor="username">Username</label><input id="username" name="username" required className="input" placeholder="e.g. ada.mlg" autoComplete="off" /></div>
            <label className="flex items-center gap-2 pb-2.5 text-sm font-semibold"><input type="checkbox" name="role" value="admin" className="h-4 w-4 accent-marian" />Make admin</label>
          </ActionForm>
        </section>
      )}

      <section className="card mt-5 p-5 sm:p-6">
        <h2 className="icon-title text-lg"><span className="icon-bubble" aria-hidden="true"><Users /></span>Members <span className="text-base font-normal muted">({count})</span></h2>
        {g.kind === "unit" && <p className="mt-2 text-sm muted">Everyone approved in {g.unit.name} or a unit below it is in this group automatically, and leaves it when they leave the unit. The unit’s admins (and admins above) run it.</p>}
        {!visibleMembers.length ? <p className="mt-3 flex items-center gap-2 text-sm muted"><Lock className="h-4 w-4" aria-hidden="true" />{a.canRead ? "No members yet." : "Members are visible to people in the group."}</p> : (
          <ul className="mt-3 divide-y divide-sky/40" data-testid="members">
            {visibleMembers.map((m) => {
              const isGroupAdmin = m.role === "admin" || adminSet.has(m.id);
              return (
                <li key={m.id} className="flex items-center gap-3 py-2.5">
                  <UserAvatar src={m.avatar} name={m.name} size={38} />
                  <div className="min-w-0 flex-1"><p className="truncate font-semibold">{m.name}{m.id === v.id && <span className="font-normal muted"> (you)</span>}</p><p className="truncate text-xs muted">@{m.username}{m.unitName ? ` · ${m.unitName}` : ""}</p></div>
                  {isGroupAdmin && <span className="chip"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />Admin</span>}
                  {a.isAdmin && g.kind === "custom" && m.id !== v.id && (
                    <div className="flex gap-1">
                      <ActionForm action={setMemberRoleAction} submit={null} className="contents"><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="userId" value={m.id} /><input type="hidden" name="role" value={m.role === "admin" ? "member" : "admin"} /><button className="chat-icon-btn small" aria-label={m.role === "admin" ? `Remove ${m.name} as admin` : `Make ${m.name} an admin`} title={m.role === "admin" ? "Remove as admin" : "Make admin"}>{m.role === "admin" ? <Shield /> : <ShieldCheck />}</button></ActionForm>
                      <ActionForm action={removeMemberAction} submit={null} className="contents"><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="userId" value={m.id} /><button className="chat-icon-btn small text-red-700" aria-label={`Remove ${m.name}`} title="Remove from group"><UserMinus /></button></ActionForm>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {a.isAdmin && (
        <section className="card mt-5 p-5 sm:p-6">
          <h2 className="icon-title text-lg"><span className="icon-bubble" aria-hidden="true"><PenLine /></span>Group details</h2>
          <ActionForm action={updateGroupAction} className="mt-3 space-y-3">
            <input type="hidden" name="groupId" value={g.id} />
            {g.kind === "custom" && <div><label className="label" htmlFor="gname">Name</label><input id="gname" name="name" defaultValue={g.name} required maxLength={80} className="input" /></div>}
            <div><label className="label" htmlFor="gdesc">Description</label><textarea id="gdesc" name="description" defaultValue={g.description} maxLength={500} rows={3} className="input" /></div>
          </ActionForm>
        </section>
      )}

      {(g.kind === "custom" && (a.status === "member" && !manager || a.isAdmin)) && (
        <section className="card mt-5 space-y-4 border-red-100 p-5 sm:p-6">
          {a.status === "member" && !manager && (
            <ActionForm action={leaveGroupAction} submit={null} className="flex flex-wrap items-center justify-between gap-3">
              <input type="hidden" name="groupId" value={g.id} />
              <p className="text-sm muted">Leave this group. You can ask to join again later.</p>
              <button className="btn-danger btn-sm"><LogOut className="h-4 w-4" aria-hidden="true" />Leave group</button>
            </ActionForm>
          )}
          {a.isAdmin && (
            <ActionForm action={archiveGroupAction} submit={null} className="flex flex-wrap items-center justify-between gap-3">
              <input type="hidden" name="groupId" value={g.id} />
              <p className="text-sm muted">{g.archivedAt ? "Restore the group so members can post again." : "Archive when the group’s work is done (e.g. after the camp). Members can still read it."}</p>
              <button className="btn-soft btn-sm"><Archive className="h-4 w-4" aria-hidden="true" />{g.archivedAt ? "Restore" : "Archive"}</button>
            </ActionForm>
          )}
          {manager && (
            <details className="rounded-xl border border-red-100 p-3">
              <summary className="cursor-pointer text-sm font-semibold text-red-700">Delete this group…</summary>
              <ActionForm action={deleteGroupAction} submit={<><Trash2 className="h-4 w-4" aria-hidden="true" />Delete forever</>} submitClass="btn-danger btn-sm" className="mt-3 space-y-2">
                <input type="hidden" name="groupId" value={g.id} />
                <label className="label" htmlFor="confirm">Messages and files are deleted for everyone. Type “{g.name}” to confirm.</label>
                <input id="confirm" name="confirm" className="input" autoComplete="off" />
              </ActionForm>
            </details>
          )}
        </section>
      )}
    </div>
  );
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Lock, Users, UserPlus, Clock, ArrowLeft } from "lucide-react";
import { getViewer } from "@/lib/auth";
import { accessFor, getGroup, groupName, markRead, memberCounts } from "@/lib/groups";
import { loadPage, loadPinned } from "@/lib/chat";
import { getChain, urlFromChain } from "@/lib/units";
import { GroupAvatar } from "@/components/groups/GroupAvatar";
import { ChatRoom } from "@/components/groups/ChatRoom";
import { MAX_FILE_MB } from "@/lib/chat-files";
import { ActionForm } from "@/components/ActionForm";
import { requestJoinAction, cancelRequestAction } from "@/app/actions/groups";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const g = await getGroup((await params).id);
  return { title: g ? groupName(g, g.unit) : "Group" };
}

export default async function GroupChat({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  const { id } = await params;
  const v = await getViewer();
  if (!v) redirect(`/login?next=/groups/${id}`);
  const g = await getGroup(id);
  if (!g) notFound();
  const a = await accessFor(v, g);
  const name = groupName(g, g.unit);
  const count = (await memberCounts([g]))[g.id];

  if (!a.canRead) {
    const unitHref = urlFromChain(await getChain(g.unit));
    return (
      <div className="container-page max-w-lg py-10">
        <Link href="/groups?tab=discover" className="link-arrow text-sm font-semibold"><ArrowLeft aria-hidden="true" />Discover groups</Link>
        <div className="card mt-4 overflow-hidden text-center">
          <div className="group-hero"><GroupAvatar group={g} unit={g.unit} size={84} /></div>
          <div className="px-6 pb-8 pt-4">
            <h1 className="font-serif text-2xl font-semibold">{name}</h1>
            <p className="mt-1 text-sm muted">{g.kind === "custom" ? g.unit.name + " · " : ""}{count} member{count === 1 ? "" : "s"}</p>
            {g.description && <p className="mx-auto mt-3 max-w-sm text-navy/75">{g.description}</p>}
            <p className="mx-auto mt-5 flex max-w-sm items-center justify-center gap-2 rounded-xl bg-mist px-3 py-2 text-sm text-navy/70"><Lock className="h-4 w-4 shrink-0" aria-hidden="true" />Only members can read the conversation.</p>
            <div className="mt-5 flex justify-center">
              {g.kind === "unit" ? <Link href={unitHref} className="btn-primary"><Users className="h-4 w-4" aria-hidden="true" />Visit {g.unit.name} to join</Link>
                : a.status === "pending" ? (
                  <ActionForm action={cancelRequestAction} submit={null} className="grid justify-items-center gap-3">
                    <input type="hidden" name="groupId" value={g.id} />
                    <span className="chip-warn"><Clock className="h-3.5 w-3.5" aria-hidden="true" />Your request is waiting for an admin</span>
                    <button className="btn-ghost btn-sm">Withdraw request</button>
                  </ActionForm>
                ) : v.status !== "verified" ? <p className="text-sm muted">Once your membership is approved you can ask to join groups.</p> : (
                  <ActionForm action={requestJoinAction} submit={<><UserPlus className="h-4 w-4" aria-hidden="true" />Ask to join</>} className="grid w-full max-w-sm gap-3 text-left" pendingText="Sending…">
                    <input type="hidden" name="groupId" value={g.id} />
                    <label className="label" htmlFor="note">A note for the admins (optional)</label>
                    <textarea id="note" name="note" maxLength={300} rows={2} className="input" placeholder="E.g. I sing alto at St Theresa’s" />
                  </ActionForm>
                )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const sp = await searchParams;
  const t0 = new Date();
  const [page, pinned] = await Promise.all([loadPage(g.id, v.id), loadPinned(g.id, v.id)]);
  await markRead(v.id, g.id);
  const reason = g.archivedAt ? "This group is archived. You can read it, but nobody can post." : v.status !== "verified" ? "Your membership is waiting for approval. You can read, but not post yet." : null;
  return (
    <ChatRoom
      groupId={g.id} meId={v.id} isAdmin={a.isAdmin} canPost={a.canPost && v.status === "verified"} disabledReason={reason}
      name={name} subtitle={`${g.kind === "unit" ? "Everyone in the unit" : g.unit.name} · ${count} member${count === 1 ? "" : "s"}`}
      avatar={<GroupAvatar group={g} unit={g.unit} size={40} />}
      init={{ ...page, pinned, serverTime: t0.toISOString() }} focusId={sp.m ?? null} maxFileMb={MAX_FILE_MB}
    />
  );
}

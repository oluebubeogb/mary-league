import Link from "next/link";
import { db, schema } from "@/db";
import { and, eq } from "drizzle-orm";
import type { Ctx } from "./ctx";
import { prayersForUnit } from "@/lib/content";
import { canContribute } from "@/lib/permissions";
import { timeAgo } from "@/lib/format";
import { Empty } from "./Shell";
import { ActionForm } from "@/components/ActionForm";
import { submitPrayerAction, prayedAction, reportAction } from "@/app/actions/community";
import { PrayerDraft } from "./PrayerDraft";
import { Eye as LiEye, UserRound as LiUserRound, HandHeart } from "lucide-react";
import { PageHeading } from "@/components/ui/PageHeading";

export async function PrayersView({ ctx }: { ctx: Ctx }) {
  const { unit, viewer, settings } = ctx;
  const canSee = settings.prayerWallPublic || !!viewer;
  const rows = canSee ? await prayersForUnit(unit) : [];
  const mine = viewer ? await db.select({ m: schema.memberships, unit: schema.units }).from(schema.memberships)
    .innerJoin(schema.units, eq(schema.units.id, schema.memberships.unitId))
    .where(and(eq(schema.memberships.userId, viewer.id), eq(schema.memberships.status, "approved"))) : [];
  const prayed = viewer ? new Set((await db.select({ id: schema.prayedMarks.requestId }).from(schema.prayedMarks).where(eq(schema.prayedMarks.userId, viewer.id))).map((r) => r.id)) : new Set<string>();
  return (
    <div className="container-page grid gap-8 py-8 lg:grid-cols-[1fr_380px]">
      <div>
        <PageHeading icon={<HandHeart />}>Prayer requests</PageHeading>
        <p className="mt-1 muted">Carry one another&apos;s burdens in prayer. Tap &ldquo;I prayed&rdquo; when you have prayed for an intention. Requests stay for 30 days.</p>
        {!canSee ? (
          <div className="mt-6"><Empty>Prayer requests are visible to members. <Link href="/login">Sign in</Link> or <Link href="/signup">join</Link>.</Empty></div>
        ) : rows.length ? (
          <ul className="mt-6 space-y-3">
            {rows.map(({ p, unit: pu, author }) => (
              <li key={p.id} className="card p-4">
                <p className="whitespace-pre-line text-[17px]">{p.body}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-semibold">{p.anonymous ? "A member" : author.displayName}</span>
                  <span className="muted">· {pu.shortName ?? pu.name} · {timeAgo(p.createdAt)}</span>
                  <span className="ml-auto flex items-center gap-2">
                    <span className="muted" aria-label={`${p.prayedCount} people prayed`}>🙏 {p.prayedCount}</span>
                    {viewer && (prayed.has(p.id)
                      ? <span className="chip">You prayed</span>
                      : <form action={prayedAction}><input type="hidden" name="id" value={p.id} /><button className="btn-soft btn-sm">I prayed</button></form>)}
                  </span>
                </div>
                {viewer && p.authorId !== viewer.id && (
                  <details className="mt-1 text-xs"><summary className="cursor-pointer muted">Report</summary>
                    <ActionForm action={reportAction} submit="Send report" submitClass="btn-soft btn-sm" className="mt-2 flex gap-2">
                      <input type="hidden" name="targetType" value="prayer" /><input type="hidden" name="targetId" value={p.id} />
                      <input name="reason" className="input max-w-xs py-1.5 text-sm" placeholder="Reason (optional)" />
                    </ActionForm>
                  </details>
                )}
              </li>
            ))}
          </ul>
        ) : <div className="mt-6"><Empty>No prayer requests here yet.</Empty></div>}
      </div>
      <aside>
        <div className="card sticky top-24 p-5">
          <h2 className="font-serif text-xl font-semibold">Share an intention</h2>
          {canContribute(viewer?.user ?? null) && mine.length ? (
            <ActionForm action={submitPrayerAction} submit="Share request" resetOnSuccess className="mt-3 space-y-3">
              <PrayerDraft />
              <div><label className="label icon-label" htmlFor="pr-unit"><span className="icon-chip" aria-hidden="true"><LiUserRound /></span>From</label>
                <select id="pr-unit" name="unitId" className="input" defaultValue={mine.find((m) => m.m.isPrimary)?.unit.id}>{mine.map(({ unit: u }) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
              <div><label className="label icon-label" htmlFor="pr-vis"><span className="icon-chip" aria-hidden="true"><LiEye /></span>Who can see it</label>
                <select id="pr-vis" name="visibility" className="input"><option value="unit">My parish</option><option value="diocese">My diocese</option><option value="national">Everyone (national)</option></select></div>
              <label className="flex items-center gap-2"><input type="checkbox" name="anonymous" /> Post anonymously (shown as &ldquo;A member&rdquo;)</label>
              <p className="text-xs muted">Every request is checked before it is shared. If you are worried or unsafe, please talk to your matron or chaplain; they are here for you.</p>
            </ActionForm>
          ) : viewer ? (
            <p className="mt-2 text-sm muted">You can share requests once your parish admin approves your membership.</p>
          ) : (
            <p className="mt-2 text-sm"><Link href="/login">Sign in</Link> or <Link href="/signup">join</Link> to share a prayer request.</p>
          )}
        </div>
      </aside>
    </div>
  );
}

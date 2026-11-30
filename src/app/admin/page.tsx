import { requireAdminViewer } from "@/lib/admin-page";
import { isEnvSuperAdmin } from "@/lib/auth";
import Link from "next/link";
import { db, schema } from "@/db";
import { and, count, eq, inArray } from "drizzle-orm";
import { getSettings } from "@/lib/settings";
import { monthSpend, aiConfigured } from "@/lib/ai";
import { subtreeCond } from "@/lib/admin-scope";
import { unitUrl } from "@/lib/units";
import { LEVEL_LABEL } from "@/lib/permissions";
import { fmtDate } from "@/lib/format";
import { recordBackupAction } from "@/app/actions/admin";
import { storageDriver } from "@/lib/storage";
import { UserRoundCheck, MessageCircleWarning, HandHeart, Images, Mic, LayoutDashboard, Church, Cpu, Eye, Wrench } from "lucide-react";
import { IconTitle } from "@/components/ui/Label";
import { PageHeading } from "@/components/ui/PageHeading";
import { UnitAvatar } from "@/components/ui/Avatar";

export default async function AdminHome() {
  const v = await requireAdminViewer("/admin"); if (!v) return null;
  const s = await getSettings();
  const scope = subtreeCond(v);
  const [[pend], [held], [heldP], [photos], [audio]] = await Promise.all([
    db.select({ n: count() }).from(schema.memberships).innerJoin(schema.units, eq(schema.units.id, schema.memberships.unitId)).where(and(eq(schema.memberships.status, "pending"), scope)),
    db.select({ n: count() }).from(schema.comments).innerJoin(schema.units, eq(schema.units.id, schema.comments.unitId)).where(and(eq(schema.comments.status, "held"), scope)),
    db.select({ n: count() }).from(schema.prayerRequests).innerJoin(schema.units, eq(schema.units.id, schema.prayerRequests.unitId)).where(and(eq(schema.prayerRequests.status, "held"), scope)),
    db.select({ n: count() }).from(schema.photos).innerJoin(schema.units, eq(schema.units.id, schema.photos.unitId)).where(and(eq(schema.photos.status, "pending"), scope)),
    db.select({ n: count() }).from(schema.rosaryAudio).where(eq(schema.rosaryAudio.status, "pending")),
  ]);
  const myUnits = v.adminUnitIds.length ? await db.select().from(schema.units).where(inArray(schema.units.id, v.adminUnitIds)) : [];
  const urls = await Promise.all(myUnits.map((u) => unitUrl(u)));
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  const backupAge = s.lastBackupAt ? Math.floor((Date.now() - new Date(s.lastBackupAt).getTime()) / 86_400_000) : null;
  const envSuper = isEnvSuperAdmin(v);
  const spend = envSuper ? await monthSpend() : 0;
  const cards: [string, number, string, React.ReactNode][] = [
    ["Members waiting", Number(pend.n), "/admin/approvals", <UserRoundCheck key="i" />], ["Held comments", Number(held.n), "/admin/moderation", <MessageCircleWarning key="i" />],
    ["Held prayer requests", Number(heldP.n), "/admin/moderation", <HandHeart key="i" />], ["Photos to review", Number(photos.n), "/admin/moderation", <Images key="i" />], ["Recordings to review", Number(audio.n), "/admin/rosary", <Mic key="i" />],
  ];
  return (
    <div className="space-y-8">
      <PageHeading icon={<LayoutDashboard />} className="fade-up">Admin dashboard</PageHeading>
      {envSuper && (backupAge === null || backupAge > 8) && (
        <div role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
          <p className="font-semibold text-amber-900">{backupAge === null ? "No backup recorded yet." : `Last backup was ${backupAge} days ago.`} Please follow the manual backup runbook (README → Backups).</p>
          <form action={recordBackupAction} className="mt-2 flex flex-wrap items-center gap-2"><label className="text-sm" htmlFor="bd">Backup taken on</label><input id="bd" type="date" name="date" className="input w-auto py-1.5" /><button className="btn-soft btn-sm">Record backup</button></form>
        </div>
      )}
      <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map(([l, n, h, icon], i) => <li key={l} className="fade-up" style={{ animationDelay: `${i * 50}ms` }}><Link href={h} className="card card-lift block p-4 no-underline"><span className="flex items-center justify-between"><span className={`block font-serif text-3xl font-bold ${n ? "text-marian" : "text-navy/40"}`}>{n}</span><span className={`icon-bubble ${n ? "" : "opacity-60"}`} aria-hidden="true">{icon}</span></span><span className="text-sm text-navy">{l}</span></Link></li>)}
      </ul>
      <section>
        <IconTitle icon={<Church />} className="text-xl">Units you run</IconTitle>
        <ul className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2">
          {myUnits.map((u, i) => (
            <li key={u.id} className="card card-lift flex min-w-0 items-start gap-3 p-4">
              <UnitAvatar unit={u} size={44} />
              <div className="min-w-0 flex-1">
                <span className="block font-semibold break-words" title={u.name}>{u.name}</span>
                <span className="text-xs muted">{LEVEL_LABEL[u.level]}</span>
                <span className="mt-2 flex flex-wrap gap-1">
                  <Link href={urls[i]} className="btn-ghost btn-sm"><Eye className="h-4 w-4" aria-hidden="true" />View</Link>
                  <Link href={`${urls[i] === "/" ? "" : urls[i]}/manage`} className="btn-soft btn-sm"><Wrench className="h-4 w-4" aria-hidden="true" />Manage</Link>
                </span>
              </div>
            </li>
          ))}
          {v.isSuperAdmin && !myUnits.length && <li className="text-sm muted">Super-admin: you can act anywhere.</li>}
        </ul>
      </section>
      {v.isSuperAdmin && (
        <section className="card p-5 text-sm">
          <IconTitle icon={<Cpu />} className="text-xl">System</IconTitle>
          <ul className="mt-2 space-y-1">
            {envSuper && <li>AI (Replicate): {aiConfigured() ? (s.aiEnabled ? `on · $${spend.toFixed(2)} of $${s.aiMonthlyBudgetUsd} this month` : "switched off") : "no REPLICATE_API_TOKEN set (site works without it)"} · <Link href="/admin/ai">Usage</Link></li>}
            <li>Media storage: {storageDriver === "s3" ? "S3 / MinIO" : "local disk"}</li>
            {envSuper && <li>Last backup: {s.lastBackupAt ? fmtDate(s.lastBackupAt) : "never recorded"}</li>}
          </ul>
        </section>
      )}
    </div>
  );
}

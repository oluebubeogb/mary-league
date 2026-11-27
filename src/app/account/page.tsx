import { redirect } from "next/navigation";
import Link from "next/link";
import { db, schema } from "@/db";
import { asc, desc, eq } from "drizzle-orm";
import { getViewer } from "@/lib/auth";
import { ActionForm } from "@/components/ActionForm";
import { updateProfileAction, changePasswordAction, logoutAction, setPrimaryAction, leaveMembershipAction, joinUnitAction } from "@/app/actions/auth";
import { markNotificationsReadAction } from "@/app/actions/admin";
import { unitUrl } from "@/lib/units";
import { routingLabel, resolveApprover } from "@/lib/approval";
import { chainFor } from "@/lib/memberships";
import { timeAgo } from "@/lib/format";
import { JoinPicker } from "./JoinPicker";
import { isMinor } from "@/lib/permissions";

export const metadata = { title: "My account" };

export default async function Account({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const v = await getViewer();
  if (!v) redirect("/login?next=/account");
  const { welcome } = await searchParams;
  const ms = await db.select({ m: schema.memberships, unit: schema.units }).from(schema.memberships).innerJoin(schema.units, eq(schema.units.id, schema.memberships.unitId)).where(eq(schema.memberships.userId, v.id)).orderBy(desc(schema.memberships.isPrimary));
  const notes = await db.select().from(schema.notifications).where(eq(schema.notifications.userId, v.id)).orderBy(desc(schema.notifications.createdAt)).limit(20);
  const dioceses = await db.select({ id: schema.units.id, name: schema.units.name }).from(schema.units).where(eq(schema.units.level, "diocese")).orderBy(asc(schema.units.shortName));
  const rows = await Promise.all(ms.map(async ({ m, unit }) => ({ m, unit, url: await unitUrl(unit), route: m.status === "pending" ? routingLabel(resolveApprover(await chainFor(unit.path), m.createdAt)) : null })));
  return (
    <div className="container-page max-w-3xl space-y-8 py-8">
      {welcome && <div className="rounded-2xl bg-powder/60 p-5"><h2 className="font-serif text-xl">Welcome, {v.user.displayName}! 💙</h2><p className="mt-1">Your parish admin will approve you soon. Meanwhile you can pray the rosary, read news and see events.</p></div>}
      <div className="flex items-center justify-between">
        <h1 className="section-title">Hello, {v.user.displayName}</h1>
        <form action={logoutAction}><button className="btn-ghost btn-sm">Sign out</button></form>
      </div>
      <p className="-mt-6 text-sm muted">@{v.user.username} · {v.user.status === "verified" ? "Verified member" : "Waiting for approval"}{isMinor(v.user.birthYear) ? " · Extra-safe settings on" : ""}</p>

      <section className="card p-5" aria-labelledby="n-h">
        <div className="flex items-center justify-between"><h2 id="n-h" className="font-serif text-xl font-semibold">Notifications</h2>
          {notes.some((n) => !n.readAt) && <form action={markNotificationsReadAction}><button className="btn-ghost btn-sm">Mark all read</button></form>}</div>
        {notes.length ? (
          <ul className="mt-2 divide-y divide-sky/40">
            {notes.map((n) => <li key={n.id} className={`py-2 ${n.readAt ? "muted" : ""}`}>{n.link ? <Link href={n.link} className="font-semibold">{n.title}</Link> : <span className="font-semibold">{n.title}</span>}{n.body && <p className="text-sm">{n.body}</p>}<p className="text-xs muted">{timeAgo(n.createdAt)}</p></li>)}
          </ul>
        ) : <p className="mt-2 text-sm muted">Nothing new.</p>}
      </section>

      <section className="card p-5" aria-labelledby="m-h">
        <h2 id="m-h" className="font-serif text-xl font-semibold">My parishes</h2>
        <p className="text-sm muted">You can belong to more than one (home, school or university parish). One is your primary parish.</p>
        <ul className="mt-3 divide-y divide-sky/40">
          {rows.map(({ m, unit, url, route }) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2 py-3">
              <Link href={url} className="font-semibold">{unit.name}</Link>
              {m.requestedParishName && <span className="text-sm muted">(asked for: {m.requestedParishName})</span>}
              {m.isPrimary && <span className="chip">Primary</span>}
              <span className={m.status === "approved" ? "chip bg-green-100 text-green-900" : m.status === "pending" ? "chip-warn" : "chip bg-red-100 text-red-900"}>{m.status}</span>
              {route && <span className="w-full text-xs muted">{route}</span>}
              <span className="ml-auto flex gap-1">
                {!m.isPrimary && <form action={setPrimaryAction}><input type="hidden" name="membershipId" value={m.id} /><button className="btn-ghost btn-sm">Make primary</button></form>}
                <form action={leaveMembershipAction}><input type="hidden" name="membershipId" value={m.id} /><button className="btn-ghost btn-sm text-red-700">Leave</button></form>
              </span>
            </li>
          ))}
          {!rows.length && <li className="py-2 text-sm muted">You haven&apos;t joined a parish yet.</li>}
        </ul>
        <details className="mt-3"><summary className="btn-soft btn-sm">+ Join a parish</summary>
          <ActionForm action={joinUnitAction} submit="Send request" className="mt-3 space-y-3"><JoinPicker dioceses={dioceses} /></ActionForm>
        </details>
      </section>

      <section className="card p-5" aria-labelledby="p-h">
        <h2 id="p-h" className="font-serif text-xl font-semibold">Profile</h2>
        <ActionForm action={updateProfileAction} className="mt-3 grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="dn">First name</label><input id="dn" name="displayName" defaultValue={v.user.displayName} className="input" /></div>
          <div><label className="label" htmlFor="em">Email (optional, never shown)</label><input id="em" name="email" type="email" defaultValue={v.user.email ?? ""} className="input" /></div>
        </ActionForm>
        <p className="mt-2 text-xs muted">Your year of birth is private and only used to set safety settings.</p>
      </section>

      <section className="card p-5" aria-labelledby="pw-h">
        <h2 id="pw-h" className="font-serif text-xl font-semibold">Password</h2>
        <ActionForm action={changePasswordAction} resetOnSuccess className="mt-3 grid gap-3 sm:grid-cols-2" submit="Change password">
          <div><label className="label" htmlFor="cur">Current</label><input id="cur" name="current" type="password" autoComplete="current-password" className="input" /></div>
          <div><label className="label" htmlFor="nw">New</label><input id="nw" name="next" type="password" autoComplete="new-password" className="input" /></div>
        </ActionForm>
      </section>
    </div>
  );
}

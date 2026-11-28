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
import { Bell, Church, UserRound, Mail, Phone, KeyRound, LogOut, BadgeCheck, Clock, ShieldCheck, Star, CheckCheck, Plus, AtSign, Lock } from "lucide-react";
import { IconLabel, IconTitle } from "@/components/ui/Label";
import { UserAvatar, UnitAvatar } from "@/components/ui/Avatar";
import { AvatarField } from "@/components/fields";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { googleConfigured } from "@/lib/google";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { EmailPrefs } from "./EmailPrefs";
import { getPrefs } from "@/lib/mail";

export const metadata = { title: "My account" };

export default async function Account({ searchParams }: { searchParams: Promise<{ welcome?: string; google?: string; reset?: string }> }) {
  const v = await getViewer();
  if (!v) redirect("/login?next=/account");
  const { welcome, google, reset } = await searchParams;
  const prefs = await getPrefs(v.id);
  const ms = await db.select({ m: schema.memberships, unit: schema.units }).from(schema.memberships).innerJoin(schema.units, eq(schema.units.id, schema.memberships.unitId)).where(eq(schema.memberships.userId, v.id)).orderBy(desc(schema.memberships.isPrimary));
  const notes = await db.select().from(schema.notifications).where(eq(schema.notifications.userId, v.id)).orderBy(desc(schema.notifications.createdAt)).limit(20);
  const dioceses = await db.select({ id: schema.units.id, name: schema.units.name }).from(schema.units).where(eq(schema.units.level, "diocese")).orderBy(asc(schema.units.shortName));
  const rows = await Promise.all(ms.map(async ({ m, unit }) => ({ m, unit, url: await unitUrl(unit), route: m.status === "pending" ? routingLabel(resolveApprover(await chainFor(unit.path), m.createdAt)) : null })));
  const u = v.user;
  return (
    <div className="container-page max-w-3xl space-y-8 py-8">
      {reset && <div className="fade-up flex items-start gap-3 rounded-2xl bg-gradient-to-br from-green-50 to-mist p-5" role="status"><ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-green-700" aria-hidden="true" /><div><h2 className="font-serif text-xl">Your new password is set</h2><p className="mt-1 text-sm">You’re signed in here and signed out everywhere else.{u.email ? " We’ve emailed you a note about the change." : ""}</p></div></div>}
      {welcome && <div className="fade-up rounded-2xl bg-gradient-to-br from-powder/70 to-mist p-5"><h2 className="font-serif text-xl">Welcome, {u.displayName}! 💙</h2><p className="mt-1">Your parish admin will approve you soon. Meanwhile you can pray the rosary, read news and see events.</p></div>}
      {google === "linked" && <p role="status" className="fade-up rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">Google is now connected. You can use “Continue with Google” to sign in.</p>}
      {google === "taken" && <p role="alert" className="fade-up rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">That Google account is already linked to another member.</p>}
      <div className="fade-up flex flex-wrap items-center gap-4">
        <UserAvatar src={u.avatarImage} name={u.displayName} size={72} className="shadow-md" />
        <div className="min-w-0 flex-1">
          <h1 className="section-title">Hello, {u.displayName}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm muted">
            <span className="inline-flex items-center gap-1"><AtSign className="h-3.5 w-3.5" aria-hidden="true" />{u.username}</span>
            {u.status === "verified" ? <span className="inline-flex items-center gap-1 text-green-800"><BadgeCheck className="h-4 w-4" aria-hidden="true" />Verified member</span> : <span className="inline-flex items-center gap-1 text-amber-800"><Clock className="h-4 w-4" aria-hidden="true" />Waiting for approval</span>}
            {v.isSuperAdmin && <span className="chip-gold"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />Super-admin</span>}
            {isMinor(u.birthYear) && <span className="inline-flex items-center gap-1"><ShieldCheck className="h-4 w-4" aria-hidden="true" />Extra-safe settings on</span>}
          </p>
        </div>
        <form action={logoutAction}><button className="btn-ghost btn-sm text-red-700 hover:bg-red-50"><LogOut className="h-4 w-4" aria-hidden="true" />Sign out</button></form>
      </div>

      <section id="notifications" className="card reveal scroll-mt-24 p-5" aria-labelledby="n-h">
        <div className="flex items-center justify-between gap-2"><IconTitle id="n-h" icon={<Bell />} className="text-xl">Notifications</IconTitle>
          {notes.some((n) => !n.readAt) && <form action={markNotificationsReadAction}><button className="btn-ghost btn-sm"><CheckCheck className="h-4 w-4" aria-hidden="true" />Mark all read</button></form>}</div>
        {notes.length ? (
          <ul className="mt-2 divide-y divide-sky/40">
            {notes.map((n) => <li key={n.id} className={`flex gap-3 py-2.5 ${n.readAt ? "muted" : ""}`}><span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-marian pulse-dot"}`} aria-hidden="true" /><div>{n.link ? <Link href={n.link} className="font-semibold">{n.title}</Link> : <span className="font-semibold">{n.title}</span>}{n.body && <p className="text-sm">{n.body}</p>}<p className="text-xs muted">{timeAgo(n.createdAt)}</p></div></li>)}
          </ul>
        ) : <p className="mt-2 text-sm muted">Nothing new.</p>}
      </section>

      <section className="card reveal p-5" aria-labelledby="m-h">
        <IconTitle id="m-h" icon={<Church />} className="text-xl">My parishes</IconTitle>
        <p className="mt-1 text-sm muted">You can belong to more than one (home, school or university parish). One is your primary parish.</p>
        <ul className="mt-3 divide-y divide-sky/40">
          {rows.map(({ m, unit, url, route }) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2 py-3">
              <UnitAvatar unit={unit} size={36} />
              <Link href={url} className="font-semibold">{unit.name}</Link>
              {m.requestedParishName && <span className="text-sm muted">(asked for: {m.requestedParishName})</span>}
              {m.isPrimary && <span className="chip"><Star className="h-3 w-3" aria-hidden="true" />Primary</span>}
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
        <details className="mt-3"><summary className="btn-soft btn-sm"><Plus className="h-4 w-4" aria-hidden="true" />Join a parish</summary>
          <ActionForm action={joinUnitAction} submit="Send request" className="mt-3 space-y-3"><JoinPicker dioceses={dioceses} /></ActionForm>
        </details>
      </section>

      <section id="profile" className="card reveal scroll-mt-24 p-5" aria-labelledby="p-h">
        <IconTitle id="p-h" icon={<UserRound />} className="text-xl">Profile</IconTitle>
        <ActionForm action={updateProfileAction} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><AvatarField name="avatar" removeName="removeAvatar" current={u.avatarImage} label="Profile picture" fallbackName={u.displayName} /></div>
          <div><IconLabel htmlFor="dn" icon={<UserRound />}>First name</IconLabel><input id="dn" name="displayName" defaultValue={u.displayName} maxLength={40} className="input" /></div>
          <div><IconLabel htmlFor="un" icon={<AtSign />}>Username</IconLabel><input id="un" value={u.username} readOnly disabled className="input opacity-70" /></div>
          <div><IconLabel htmlFor="em" icon={<Mail />} hint="(optional, never shown)">Email</IconLabel><input id="em" name="email" type="email" autoComplete="email" defaultValue={u.email ?? ""} className="input" placeholder="ada@example.com" /></div>
          <div><IconLabel htmlFor="ph" icon={<Phone />} hint="(optional, never shown)">Phone</IconLabel><input id="ph" name="phone" type="tel" autoComplete="tel" defaultValue={u.phone ?? ""} className="input" placeholder="0803 123 4567" /></div>
        </ActionForm>
        <p className="mt-3 text-xs muted"><Lock className="mr-1 inline h-3 w-3" aria-hidden="true" />You can sign in with your username, email or phone. Your year of birth is private and only used to set safety settings.</p>
      </section>

      <EmailPrefs prefs={prefs} email={u.email} />

      <section id="settings" className="card reveal scroll-mt-24 space-y-5 p-5" aria-labelledby="pw-h">
        <IconTitle id="pw-h" icon={<KeyRound />} className="text-xl">Sign-in settings</IconTitle>
        <ActionForm action={changePasswordAction} resetOnSuccess className="grid gap-4 sm:grid-cols-2" submit={u.passwordHash ? "Change password" : "Add password"}>
          {u.passwordHash && <div><IconLabel htmlFor="cur" icon={<Lock />}>Current password</IconLabel><PasswordInput id="cur" name="current" autoComplete="current-password" /></div>}
          <div><IconLabel htmlFor="nw" icon={<KeyRound />} hint="(8+ characters)">New password</IconLabel><PasswordInput id="nw" name="next" autoComplete="new-password" minLength={8} /></div>
        </ActionForm>
        {googleConfigured() && (
          <div className="border-t border-sky/40 pt-4">
            {u.googleId ? <p className="flex items-center gap-2 text-sm"><BadgeCheck className="h-4 w-4 text-green-700" aria-hidden="true" />Google is connected to your account.</p>
              : <div className="max-w-xs"><p className="mb-2 text-sm muted">Connect Google to sign in with one tap.</p><GoogleButton label="Connect Google" next="/account" /></div>}
          </div>
        )}
      </section>
    </div>
  );
}

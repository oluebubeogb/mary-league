import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { AtSign, Cake, Phone, UserRound, Mail } from "lucide-react";
import { db, schema } from "@/db";
import { getViewer, unsignValue } from "@/lib/auth";
import { GOOGLE_PENDING_COOKIE, type PendingGoogle } from "@/lib/google";
import { suggestUsername } from "@/lib/identity";
import { USERNAME_MIN, USERNAME_MAX } from "@/lib/permissions";
import { ActionForm } from "@/components/ActionForm";
import { completeGoogleSignupAction } from "@/app/actions/auth";
import { IconLabel } from "@/components/ui/Label";
import { JoinPicker } from "@/app/account/JoinPicker";
import { UserAvatar } from "@/components/ui/Avatar";

export const metadata = { title: "Choose your username" };

export default async function GoogleSignup() {
  if (await getViewer()) redirect("/account");
  const g = unsignValue<PendingGoogle>((await cookies()).get(GOOGLE_PENDING_COOKIE)?.value);
  if (!g) redirect("/signup");
  const dioceses = await db.select({ id: schema.units.id, name: schema.units.name }).from(schema.units).where(eq(schema.units.level, "diocese")).orderBy(asc(schema.units.shortName));
  const suggestion = suggestUsername(g.email ?? g.givenName ?? g.name);
  return (
    <div className="auth-bg">
      <div className="container-page max-w-lg py-10">
        <div className="fade-up flex flex-col items-center text-center">
          <UserAvatar src={g.picture} name={g.name || "?"} size={72} className="shadow-md" />
          <h1 className="mt-3 text-3xl font-semibold">Almost there, {g.givenName || "friend"}! 🌸</h1>
          <p className="mt-1 muted">Pick a username so your sisters can find you. You&apos;ll keep signing in with Google.</p>
        </div>
        <ActionForm action={completeGoogleSignupAction} submit="Create my account" submitClass="btn-primary w-full" pendingText="Creating your account…" className="card fade-up mt-6 space-y-4 p-6">
          {g.email && <p className="flex items-center gap-2 rounded-xl bg-mist px-3 py-2 text-sm"><Mail className="h-4 w-4 text-marian" aria-hidden="true" />{g.email}</p>}
          <div>
            <IconLabel htmlFor="gu" icon={<AtSign />} hint={`(at least ${USERNAME_MIN} characters)`}>Username</IconLabel>
            <input id="gu" name="username" required minLength={USERNAME_MIN} maxLength={USERNAME_MAX} pattern="[a-z0-9_.]+" defaultValue={suggestion} autoCapitalize="none" spellCheck={false} className="input" title={`At least ${USERNAME_MIN} characters: lowercase letters, numbers, dot or underscore`} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><IconLabel htmlFor="gn" icon={<UserRound />}>First name</IconLabel><input id="gn" name="displayName" required maxLength={40} defaultValue={g.givenName} className="input" /></div>
            <div><IconLabel htmlFor="gy" icon={<Cake />} hint="(private)">Year you were born</IconLabel><input id="gy" name="birthYear" required inputMode="numeric" pattern="\d{4}" placeholder="e.g. 2010" className="input" /></div>
          </div>
          <div><IconLabel htmlFor="gp" icon={<Phone />} hint="(optional)">Phone number</IconLabel><input id="gp" name="phone" type="tel" autoComplete="tel" placeholder="0803 123 4567" className="input" /></div>
          <JoinPicker dioceses={dioceses} />
          <p className="text-xs muted">By joining you agree to our <Link href="/privacy">privacy and safeguarding rules</Link>. Only your first name and parish are shown.</p>
        </ActionForm>
      </div>
    </div>
  );
}

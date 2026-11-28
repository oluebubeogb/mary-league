import Link from "next/link";
import { cookies } from "next/headers";
import { LockKeyhole, KeyRound, ShieldCheck, TimerOff, ArrowLeft } from "lucide-react";
import { Logo } from "@/components/Header";
import { ActionForm } from "@/components/ActionForm";
import { IconLabel } from "@/components/ui/Label";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { resetPasswordAction } from "@/app/actions/reset";
import { peekToken, RESET_COOKIE } from "@/lib/password-reset";

export const metadata = { title: "Choose a new password", robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string; via?: string }> }) {
  const { token } = await searchParams;
  const raw = token || (await cookies()).get(RESET_COOKIE)?.value || "";
  const found = await peekToken(raw);
  return (
    <div className="auth-bg">
      <div className="container-page max-w-md py-12">
        <div className="fade-up flex justify-center"><Logo size={76} className="float-soft" /></div>
        {found ? (
          <>
            <h1 className="fade-up mt-4 text-center text-3xl font-semibold" style={{ animationDelay: "60ms" }}>Choose a new password</h1>
            <p className="fade-up mt-1 text-center muted" style={{ animationDelay: "100ms" }}>For <strong className="text-navy">@{found.user.username}</strong>. {found.user.passwordHash ? "" : "You’ll be able to sign in with it as well as Google."}</p>
            <div className="card fade-up mt-6 p-6" style={{ animationDelay: "140ms" }}>
              <ActionForm action={resetPasswordAction} submit={<><ShieldCheck className="h-4 w-4" aria-hidden="true" />Save new password</>} submitClass="btn-primary w-full" pendingText="Saving…" className="space-y-4">
                {token && <input type="hidden" name="token" value={token} />}
                <div>
                  <IconLabel htmlFor="password" icon={<KeyRound />} hint="(at least 8 characters)">New password</IconLabel>
                  <PasswordInput id="password" name="password" autoComplete="new-password" minLength={8} required />
                </div>
                <div>
                  <IconLabel htmlFor="confirm" icon={<LockKeyhole />}>Type it again</IconLabel>
                  <PasswordInput id="confirm" name="confirm" autoComplete="new-password" minLength={8} required />
                </div>
                <p className="text-xs muted">Saving signs you out on your other devices and signs you in here.</p>
              </ActionForm>
            </div>
          </>
        ) : (
          <div className="card fade-up mt-6 p-6 text-center" data-testid="reset-invalid">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-amber-50 text-amber-700" style={{ animation: "pop .5s cubic-bezier(.22,1,.36,1) both" }}><TimerOff className="h-8 w-8" aria-hidden="true" /></span>
            <h1 className="mt-4 text-2xl font-semibold">This link has expired</h1>
            <p className="mt-2 text-sm muted">Reset links work once and only for a short time. Please ask for a new one.</p>
            <Link href="/forgot-password" className="btn-primary mt-5 w-full">Start again</Link>
          </div>
        )}
        <p className="fade-up mt-5 text-center text-sm" style={{ animationDelay: "180ms" }}><Link href="/login" className="inline-flex items-center gap-1 font-semibold"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to sign in</Link></p>
      </div>
    </div>
  );
}

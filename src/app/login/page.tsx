import Link from "next/link";
import { redirect } from "next/navigation";
import { AtSign, KeyRound, Heart, UserRoundPlus } from "lucide-react";
import { ActionForm } from "@/components/ActionForm";
import { loginAction } from "@/app/actions/auth";
import { Logo } from "@/components/Header";
import { IconLabel } from "@/components/ui/Label";
import { GoogleButton, OrDivider } from "@/components/auth/GoogleButton";
import { googleConfigured } from "@/lib/google";
import { getViewer } from "@/lib/auth";
import { PasswordInput } from "@/components/auth/PasswordInput";

export const metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  "google-off": "Google sign-in isn't set up on this site yet. Please use your username, email or phone.",
  "google-cancelled": "Google sign-in was cancelled.",
  "google-state": "That Google sign-in link expired. Please try again.",
  "google-failed": "We couldn't reach Google just now. Please try again.",
  suspended: "This account is suspended. Contact your parish admin.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  if (await getViewer()) redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : "/account");
  const google = googleConfigured();
  return (
    <div className="auth-bg">
      <div className="container-page max-w-md py-12">
        <div className="fade-up flex justify-center"><Logo size={76} className="float-soft" /></div>
        <h1 className="fade-up mt-4 text-center text-3xl font-semibold" style={{ animationDelay: "60ms" }}>Welcome back <Heart className="inline h-6 w-6 fill-powder text-marian" aria-hidden="true" /></h1>
        <p className="fade-up mt-1 text-center muted" style={{ animationDelay: "100ms" }}>Sign in with your username, email or phone number.</p>
        {error && ERRORS[error] && <p role="alert" className="fade-up mt-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{ERRORS[error]}</p>}
        <div className="card fade-up mt-6 space-y-4 p-6" style={{ animationDelay: "140ms" }}>
          {google && <><GoogleButton next={next} /><OrDivider /></>}
          <ActionForm action={loginAction} submit="Sign in" submitClass="btn-primary w-full" pendingText="Signing in…" className="space-y-4">
            <input type="hidden" name="next" value={next ?? ""} />
            <div>
              <IconLabel htmlFor="identifier" icon={<AtSign />}>Username, email or phone</IconLabel>
              <input id="identifier" name="identifier" autoComplete="username" autoCapitalize="none" spellCheck={false} required className="input" placeholder="e.g. ada.mlg, ada@example.com or 0803 123 4567" />
            </div>
            <div>
              <div className="flex items-end justify-between gap-2">
                <IconLabel htmlFor="password" icon={<KeyRound />}>Password</IconLabel>
                <Link href="/forgot-password" className="mb-1 text-xs font-semibold">Forgot password?</Link>
              </div>
              <PasswordInput id="password" name="password" autoComplete="current-password" required />
            </div>
          </ActionForm>
        </div>
        <p className="fade-up mt-5 text-center text-sm" style={{ animationDelay: "180ms" }}><UserRoundPlus className="mr-1 inline h-4 w-4" aria-hidden="true" />New here? <Link href="/signup" className="font-semibold">Join the Mary League</Link></p>
      </div>
    </div>
  );
}

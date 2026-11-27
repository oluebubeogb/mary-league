import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { loginAction } from "@/app/actions/auth";
import { Logo } from "@/components/Header";

export const metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="container-page max-w-md py-12">
      <div className="flex justify-center"><Logo size={56} /></div>
      <h1 className="mt-4 text-center text-3xl font-semibold">Welcome back</h1>
      <ActionForm action={loginAction} submit="Sign in" submitClass="btn-primary w-full" pendingText="Signing in…" className="card mt-6 space-y-4 p-6">
        <input type="hidden" name="next" value={next ?? ""} />
        <div><label className="label" htmlFor="username">Username</label><input id="username" name="username" autoComplete="username" autoCapitalize="none" required className="input" /></div>
        <div><label className="label" htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required className="input" /></div>
      </ActionForm>
      <p className="mt-4 text-center text-sm">New here? <Link href="/signup">Join the Mary League</Link></p>
      <p className="mt-2 text-center text-xs muted">Forgot your password? Ask your parish admin to help you.</p>
    </div>
  );
}

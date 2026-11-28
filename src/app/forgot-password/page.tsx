import Link from "next/link";
import { redirect } from "next/navigation";
import { KeyRound, ArrowLeft } from "lucide-react";
import { Logo } from "@/components/Header";
import { getViewer } from "@/lib/auth";
import { ForgotPassword } from "@/components/auth/ForgotPassword";

export const metadata = { title: "Forgot password" };

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ via?: string; expired?: string }> }) {
  const { via, expired } = await searchParams;
  if (await getViewer()) redirect("/account#settings");
  return (
    <div className="auth-bg">
      <div className="container-page max-w-md py-12">
        <div className="fade-up flex justify-center"><Logo size={76} className="float-soft" /></div>
        <h1 className="fade-up mt-4 text-center text-3xl font-semibold" style={{ animationDelay: "60ms" }}>Forgot your password? <KeyRound className="inline h-6 w-6 text-marian" aria-hidden="true" /></h1>
        <p className="fade-up mt-1 text-center muted" style={{ animationDelay: "100ms" }}>No worries. Choose how you’d like to reset it.</p>
        {expired && <p role="alert" className="fade-up mt-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">That reset link has expired or was already used. Please ask for a new one.</p>}
        <div className="card fade-up mt-6 p-6" style={{ animationDelay: "140ms" }}>
          <ForgotPassword initial={via === "phone" ? "phone" : "email"} />
        </div>
        <p className="fade-up mt-5 text-center text-sm" style={{ animationDelay: "180ms" }}><Link href="/login" className="inline-flex items-center gap-1 font-semibold"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to sign in</Link></p>
      </div>
    </div>
  );
}

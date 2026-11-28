import Link from "next/link";
import { MailX, MailCheck, BellOff, Settings2, Undo2, TriangleAlert } from "lucide-react";
import { Logo } from "@/components/Header";
import { PREF_LABELS, readUnsubscribeToken, type PrefKey } from "@/lib/mail";
import { unsubscribeAction, resubscribeAction } from "@/app/actions/email";

export const metadata = { title: "Email preferences", robots: { index: false } };

export default async function Unsubscribe({ searchParams }: { searchParams: Promise<{ t?: string; done?: string; undone?: string; bad?: string }> }) {
  const sp = await searchParams;
  const v = readUnsubscribeToken(sp.t);
  const label = (k: string) => (k === "all" ? "all activity emails" : `${PREF_LABELS[k as PrefKey]?.label.toLowerCase() ?? k} emails`);
  return (
    <div className="auth-bg">
      <div className="container-page max-w-md py-12">
        <div className="fade-up flex justify-center"><Logo size={72} className="float-soft" /></div>
        <div className="card fade-up mt-6 p-6 text-center" style={{ animationDelay: "80ms" }}>
          {!v ? (
            <>
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-amber-50 text-amber-700"><TriangleAlert className="h-8 w-8" aria-hidden="true" /></span>
              <h1 className="mt-4 text-2xl font-semibold">This link doesn’t work</h1>
              <p className="mt-2 text-sm muted">Sign in and open your account to change which emails you get.</p>
              <Link href="/account#email" className="btn-primary mt-5 w-full"><Settings2 className="h-4 w-4" aria-hidden="true" />Email preferences</Link>
            </>
          ) : sp.done ? (
            <>
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-gradient-to-br from-mist to-powder text-marian" style={{ animation: "pop .5s cubic-bezier(.22,1,.36,1) both" }}><BellOff className="h-8 w-8" aria-hidden="true" /></span>
              <h1 className="mt-4 text-2xl font-semibold" data-testid="unsub-done">You’re unsubscribed</h1>
              <p className="mt-2 text-sm muted">We won’t send you {label(sp.done)} any more. Security emails (like password resets) still come through.</p>
              <form action={resubscribeAction} className="mt-5"><input type="hidden" name="t" value={sp.t} /><input type="hidden" name="scope" value={sp.done} />
                <button className="btn-soft w-full"><Undo2 className="h-4 w-4" aria-hidden="true" />Undo</button></form>
              <Link href="/account#email" className="btn-ghost mt-2 w-full"><Settings2 className="h-4 w-4" aria-hidden="true" />Choose exactly what I get</Link>
            </>
          ) : sp.undone ? (
            <>
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-gradient-to-br from-mist to-powder text-marian" style={{ animation: "pop .5s cubic-bezier(.22,1,.36,1) both" }}><MailCheck className="h-8 w-8" aria-hidden="true" /></span>
              <h1 className="mt-4 text-2xl font-semibold">Welcome back 💙</h1>
              <p className="mt-2 text-sm muted">You’ll get those emails again.</p>
              <Link href="/" className="btn-primary mt-5 w-full">Go to the Mary League</Link>
            </>
          ) : (
            <>
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-gradient-to-br from-mist to-powder text-marian"><MailX className="h-8 w-8" aria-hidden="true" /></span>
              <h1 className="mt-4 text-2xl font-semibold">Unsubscribe?</h1>
              <p className="mt-2 text-sm muted">Choose what to stop. You can change your mind any time in your account.</p>
              <form action={unsubscribeAction} className="mt-5 space-y-2"><input type="hidden" name="t" value={sp.t} />
                {v.k !== "all" && <button name="scope" value={v.k} className="btn-primary w-full">Stop {label(v.k)}</button>}
                <button name="scope" value="all" className={v.k === "all" ? "btn-primary w-full" : "btn-soft w-full"}>Stop all activity emails</button>
              </form>
              <Link href="/account#email" className="btn-ghost mt-2 w-full"><Settings2 className="h-4 w-4" aria-hidden="true" />Manage preferences instead</Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

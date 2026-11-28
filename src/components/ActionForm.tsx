"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import type { ActionState } from "@/lib/guard";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

export function SubmitButton({ children, className = "btn-primary", pendingText = "Saving…", busy }: { children: React.ReactNode; className?: string; pendingText?: string; busy?: boolean }) {
  const status = useFormStatus();
  const pending = busy ?? status.pending;
  return <button type="submit" className={className} disabled={pending} aria-busy={pending}>{pending ? pendingText : children}</button>;
}

export function ActionForm({ action, children, submit = "Save", className = "space-y-4", resetOnSuccess = false, submitClass, pendingText }: {
  action: Action; children: React.ReactNode; submit?: React.ReactNode | null; className?: string; resetOnSuccess?: boolean; submitClass?: string; pendingText?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => { if (state?.ok && resetOnSuccess) ref.current?.reset(); }, [state, resetOnSuccess]);
  useEffect(() => { if (state?.ok && state.redirect) router.push(state.redirect); }, [state, router]);
  return (
    // With JS we submit by hand so React does not clear the fields when the server returns an error.
    <form ref={ref} action={formAction} className={className} onSubmit={(e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
      startTransition(() => formAction(fd));
    }}>
      {children}
      {state?.error && <p role="alert" className="col-span-full rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{state.error}</p>}
      {state?.ok && state.message && <p role="status" className="col-span-full rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">{state.message}</p>}
      {submit !== null && <div className="col-span-full"><SubmitButton className={submitClass} pendingText={pendingText} busy={pending}>{submit}</SubmitButton></div>}
    </form>
  );
}

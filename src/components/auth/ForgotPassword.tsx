"use client";
import { useActionState, useRef, useState, startTransition } from "react";
import { Mail, Smartphone, CalendarDays, ArrowLeft, ArrowRight, MailCheck, ShieldCheck, Send } from "lucide-react";
import { IconLabel } from "@/components/ui/Label";
import { SubmitButton } from "@/components/ActionForm";
import { normalizePhone } from "@/lib/identity";
import { requestEmailResetAction, phoneResetAction } from "@/app/actions/reset";

type Method = "email" | "phone";

/** Email or phone choice with a sliding pill, then the matching steps. */
export function ForgotPassword({ initial = "email" }: { initial?: Method }) {
  const [method, setMethod] = useState<Method>(initial);
  return (
    <div>
      <div className="seg" role="tablist" aria-label="How do you want to reset your password?" data-on={method}>
        <span className="seg-pill" aria-hidden="true" />
        <button type="button" role="tab" id="tab-email" aria-selected={method === "email"} aria-controls="panel-email" className="seg-btn" onClick={() => setMethod("email")}><Mail aria-hidden="true" />Email</button>
        <button type="button" role="tab" id="tab-phone" aria-selected={method === "phone"} aria-controls="panel-phone" className="seg-btn" onClick={() => setMethod("phone")}><Smartphone aria-hidden="true" />Phone</button>
      </div>
      <div className="mt-5">
        {method === "email" ? <EmailPanel key="email" /> : <PhonePanel key="phone" />}
      </div>
    </div>
  );
}

function submitWith(formAction: (fd: FormData) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  };
}

function EmailPanel() {
  const [state, formAction, pending] = useActionState(requestEmailResetAction, null);
  const [email, setEmail] = useState("");
  if (state?.ok) {
    return (
      <div id="panel-email" role="tabpanel" aria-labelledby="tab-email" className="slide-in-right text-center" data-testid="email-sent">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-gradient-to-br from-mist to-powder text-marian shadow-sm" style={{ animation: "pop .5s cubic-bezier(.22,1,.36,1) both" }}><MailCheck className="h-8 w-8" aria-hidden="true" /></span>
        <h2 className="mt-4 text-xl font-semibold">Check your email</h2>
        <p role="status" className="mt-2 text-sm muted">{state.message}</p>
        <p className="mt-4 text-xs muted">Sent to <strong className="text-navy">{email}</strong>. Nothing there after a few minutes? Check spam, or try the phone option.</p>
        <button type="button" className="btn-soft btn-sm mt-5" onClick={() => { const f = new FormData(); f.set("email", email); startTransition(() => formAction(f)); }} disabled={pending}><Send className="h-4 w-4" aria-hidden="true" />{pending ? "Sending…" : "Send again"}</button>
      </div>
    );
  }
  return (
    <form id="panel-email" role="tabpanel" aria-labelledby="tab-email" className="slide-in-left space-y-4" onSubmit={submitWith(formAction)}>
      <p className="text-sm muted">Enter the email on your account and we’ll send you a link to choose a new password.</p>
      <div>
        <IconLabel htmlFor="email" icon={<Mail />}>Email address</IconLabel>
        <input id="email" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required className="input" placeholder="ada@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      {state?.error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{state.error}</p>}
      <SubmitButton className="btn-primary w-full" pendingText="Sending…" busy={pending}><Send className="h-4 w-4" aria-hidden="true" />Send reset link</SubmitButton>
    </form>
  );
}

function PhonePanel() {
  const [state, formAction, pending] = useActionState(phoneResetAction, null);
  const [step, setStep] = useState<1 | 2>(1);
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const yearRef = useRef<HTMLInputElement>(null);
  const next = (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalizePhone(phone)) { setPhoneError("Enter a valid Nigerian phone number, e.g. 0803 123 4567."); return; }
    setPhoneError(""); setStep(2);
    setTimeout(() => yearRef.current?.focus(), 60);
  };
  return (
    <div id="panel-phone" role="tabpanel" aria-labelledby="tab-phone">
      <ol className="steps" aria-label="Steps">
        <li className={step >= 1 ? "on" : ""}><span>1</span>Phone</li>
        <li className={step >= 2 ? "on" : ""}><span>2</span>Year of birth</li>
        <li><span>3</span>New password</li>
      </ol>
      {step === 1 ? (
        <form key="s1" className="slide-in-left mt-4 space-y-4" onSubmit={next} noValidate>
          <p className="text-sm muted">Enter the phone number on your account.</p>
          <div>
            <IconLabel htmlFor="phone" icon={<Smartphone />}>Phone number</IconLabel>
            <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required className="input" placeholder="0803 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!phoneError} aria-describedby={phoneError ? "phone-err" : undefined} />
          </div>
          {phoneError && <p id="phone-err" role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{phoneError}</p>}
          <button type="submit" className="btn-primary w-full">Continue<ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
        </form>
      ) : (
        <form key="s2" className="slide-in-right mt-4 space-y-4" onSubmit={submitWith(formAction)}>
          <input type="hidden" name="phone" value={phone} />
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-mist px-3 py-2 text-sm">
            <span className="flex items-center gap-2"><Smartphone className="h-4 w-4 text-marian" aria-hidden="true" /><strong>{normalizePhone(phone) ?? phone}</strong></span>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setStep(1)}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Change</button>
          </div>
          <div>
            <IconLabel htmlFor="birthYear" icon={<CalendarDays />}>Year you were born</IconLabel>
            <input ref={yearRef} id="birthYear" name="birthYear" type="text" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="bday-year" required className="input" placeholder="e.g. 2008" />
          </div>
          {state?.error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{state.error}</p>}
          <SubmitButton className="btn-primary w-full" pendingText="Checking…" busy={pending}><ShieldCheck className="h-4 w-4" aria-hidden="true" />Verify and continue</SubmitButton>
          <p className="text-xs muted">For your safety we allow only a few tries each hour. Stuck? Your parish admin can help.</p>
        </form>
      )}
    </div>
  );
}

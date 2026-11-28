"use client";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { signupAction } from "@/app/actions/auth";
import { Send, SkipForward, Church, MapPin, UserRound } from "lucide-react";
import { normalizeEmail, normalizePhone } from "@/lib/identity";
import { USERNAME_MIN, USERNAME_MAX } from "@/lib/permissions";

type Msg = { from: "bot" | "me"; text: string };
type Step = "name" | "username" | "contact" | "year" | "diocese" | "parish" | "password" | "done";
interface Parish { id: string; name: string; level: string }

/** Friendly, chat-style sign-up: one light question at a time. */
export function SignupChat({ dioceses }: { dioceses: { id: string; name: string }[] }) {
  const [step, setStep] = useState<Step>("name");
  const [msgs, setMsgs] = useState<Msg[]>([{ from: "bot", text: "Hello and welcome! 💙 What's your first name?" }]);
  const [data, setData] = useState({ displayName: "", username: "", email: "", phone: "", birthYear: "", dioceseId: "", unitId: "", parishName: "", password: "" });
  const [input, setInput] = useState("");
  const [parishes, setParishes] = useState<Parish[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [state, action, pending] = useActionState(signupAction, null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); inputRef.current?.focus(); }, [msgs, step]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- react to the server action result
  useEffect(() => { if (state?.error) { setMsgs((m) => [...m, { from: "bot", text: `Hmm: ${state.error}` }]); const e = state.error.toLowerCase(); setStep(e.includes("username") ? "username" : e.includes("email") || e.includes("phone") ? "contact" : "password"); } }, [state]);

  const say = (me: string, bot: string, next: Step) => { setMsgs((m) => [...m, { from: "me", text: me }, { from: "bot", text: bot }]); setStep(next); setInput(""); setErr(null); };

  function skipContact() {
    setData((d) => ({ ...d, email: "", phone: "" }));
    say("Skip for now", "No problem! What year were you born? (We keep this private. It just helps us keep everyone safe.)", "year");
  }

  async function loadParishes(dioceseId: string) {
    const r = await fetch(`/api/units/parishes?diocese=${dioceseId}`);
    setParishes(r.ok ? await r.json() : []);
  }

  function submitText() {
    const v = input.trim();
    if (step === "name") {
      if (!v || v.length > 40 || /\d{5,}|@/.test(v)) return setErr("Just your first name, please.");
      setData((d) => ({ ...d, displayName: v }));
      return say(v, `Lovely to meet you, ${v}! 🌸 Pick a username for signing in: at least ${USERNAME_MIN} characters, lowercase letters and numbers (dot or underscore is fine).`, "username");
    }
    if (step === "username") {
      const u = v.toLowerCase();
      if (u.length < USERNAME_MIN) return setErr(`Your username must be at least ${USERNAME_MIN} characters.`);
      if (u.length > USERNAME_MAX) return setErr(`At most ${USERNAME_MAX} characters, please.`);
      if (!/^[a-z0-9_.]+$/.test(u) || /^[._]|[._]$/.test(u)) return setErr("Use lowercase letters, numbers, dot or underscore (not at the start or end).");
      if (/\d{6,}/.test(u) || /@/.test(u)) return setErr("Please don't use a phone number or email in your username.");
      setData((d) => ({ ...d, username: u }));
      return say(u, "Great choice! Would you like to add your email or phone number? You'll be able to sign in with it too. (Optional, never shown to anyone.)", "contact");
    }
    if (step === "contact") {
      if (!v) return skipContact();
      if (v.includes("@")) {
        const e = normalizeEmail(v); if (!e) return setErr("That email doesn't look right.");
        setData((d) => ({ ...d, email: e, phone: "" }));
        return say(e, "Thank you! What year were you born? (We keep this private. It just helps us keep everyone safe.)", "year");
      }
      const p = normalizePhone(v); if (!p) return setErr("Type an email, or a phone number like 0803 123 4567.");
      setData((d) => ({ ...d, phone: p, email: "" }));
      return say(v, "Thank you! What year were you born? (We keep this private. It just helps us keep everyone safe.)", "year");
    }
    if (step === "year") {
      const y = Number(v); const now = new Date().getFullYear();
      if (!/^\d{4}$/.test(v) || y < now - 110 || y > now - 3) return setErr("Type the year, like 2010.");
      setData((d) => ({ ...d, birthYear: v }));
      const young = now - y < 19;
      return say(v, `${young ? "Thank you! We keep younger members extra safe: your posts are checked by an admin first. " : "Thank you! "}Which diocese is your parish in?`, "diocese");
    }
    if (step === "parish") {
      if (!v) return setErr("Type your parish name.");
      setData((d) => ({ ...d, parishName: v, unitId: "" }));
      return say(v, "Thanks! Your diocese admins will add your parish and approve you. Last step: choose a password (at least 8 characters).", "password");
    }
    if (step === "password") {
      if (v.length < 8) return setErr("At least 8 characters, please.");
      setData((d) => ({ ...d, password: v }));
      setMsgs((m) => [...m, { from: "me", text: "••••••••" }, { from: "bot", text: "Creating your account… 🙏" }]);
      setStep("done"); setInput("");
      setTimeout(() => formRef.current?.requestSubmit(), 50);
    }
  }

  return (
    <div className="card mt-6 flex flex-col p-4">
      <div className="max-h-[60vh] min-h-72 space-y-3 overflow-y-auto pr-1" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={`msg-in flex items-end gap-2 ${m.from === "me" ? "justify-end" : "justify-start"}`}>
            {m.from === "bot" && <img src="/brand/rosary-logo-160.webp" alt="" width={28} height={28} className="h-7 w-7 shrink-0 rounded-full bg-white ring-1 ring-sky/60" />}
            <p className={`max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm ${m.from === "me" ? "rounded-br-md bg-marian text-white" : "rounded-bl-md bg-mist text-navy"}`}>{m.text}</p>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <div className="mt-4 border-t border-sky/40 pt-4">
        {step === "diocese" ? (
          <div>
            <label className="label icon-label" htmlFor="sd"><span className="icon-chip" aria-hidden="true"><MapPin /></span>Your diocese</label>
            <select id="sd" className="input" defaultValue="" onChange={(e) => {
              const d = dioceses.find((x) => x.id === e.target.value); if (!d) return;
              setData((x) => ({ ...x, dioceseId: d.id })); loadParishes(d.id);
              say(d.name, "And your parish?", "parish");
            }}>
              <option value="" disabled>Choose…</option>
              {dioceses.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <button type="button" className="btn-ghost btn-sm mt-2" onClick={() => say("I'm not sure", "No problem, you can join a parish later from your account. Choose a password (at least 8 characters).", "password")}>I&apos;m not sure yet</button>
          </div>
        ) : step === "parish" && parishes && parishes.length > 0 ? (
          <div className="space-y-2">
            <label className="label icon-label" htmlFor="sp"><span className="icon-chip" aria-hidden="true"><Church /></span>Choose your parish or station</label>
            <select id="sp" className="input" defaultValue="" onChange={(e) => {
              const p = parishes.find((x) => x.id === e.target.value); if (!p) return;
              setData((x) => ({ ...x, unitId: p.id, parishName: "" }));
              say(p.name, "Wonderful! Your parish admin will welcome you. Last step: choose a password (at least 8 characters).", "password");
            }}>
              <option value="" disabled>Choose…</option>
              {parishes.map((p) => <option key={p.id} value={p.id}>{p.name}{p.level === "station" ? " (station)" : ""}</option>)}
            </select>
            <p className="text-sm muted">Not listed? Type its name below.</p>
            <form onSubmit={(e) => { e.preventDefault(); submitText(); }} className="flex gap-2">
              <input ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} className="input" placeholder="Parish name" aria-label="Parish name" />
              <button className="btn-primary" aria-label="Send"><Send className="h-4 w-4" aria-hidden="true" /></button>
            </form>
          </div>
        ) : step !== "done" ? (
          <form onSubmit={(e) => { e.preventDefault(); submitText(); }} className="flex flex-wrap gap-2">
            <label htmlFor="chat-in" className="sr-only">Your answer</label>
            <span className="hidden h-11 w-11 shrink-0 place-items-center rounded-full bg-mist text-marian sm:grid" aria-hidden="true"><UserRound className="h-5 w-5" /></span>
            <input id="chat-in" ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} className="input min-w-0 flex-1 basis-40"
              type={step === "password" ? "password" : step === "year" ? "number" : step === "contact" && input.includes("@") ? "email" : "text"} inputMode={step === "year" ? "numeric" : undefined}
              autoComplete={step === "password" ? "new-password" : step === "username" ? "username" : step === "name" ? "given-name" : step === "contact" ? "email" : "off"}
              autoCapitalize={step === "username" || step === "contact" ? "none" : undefined}
              minLength={step === "username" ? USERNAME_MIN : undefined}
              placeholder={step === "parish" ? "Your parish name" : step === "year" ? "e.g. 2010" : step === "contact" ? "ada@example.com or 0803 123 4567" : step === "username" ? "e.g. ada.mlg" : "Type here…"} />
            <button className="btn-primary" disabled={pending}><Send className="h-4 w-4" aria-hidden="true" />Send</button>
            {step === "contact" && <button type="button" className="btn-ghost btn-sm" onClick={skipContact}><SkipForward className="h-4 w-4" aria-hidden="true" />Skip</button>}
          </form>
        ) : null}
        {err && <p role="alert" className="mt-2 text-sm text-red-700">{err}</p>}
        <p className="mt-3 text-xs muted">By joining you agree to our <Link href="/privacy">privacy and safeguarding rules</Link>. No public profiles; only your first name and parish are shown.</p>
      </div>

      <form ref={formRef} action={action} hidden>
        {Object.entries(data).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} readOnly />)}
      </form>
    </div>
  );
}

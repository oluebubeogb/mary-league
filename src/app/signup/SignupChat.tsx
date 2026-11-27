"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { signupAction } from "@/app/actions/auth";

type Msg = { from: "bot" | "me"; text: string };
type Step = "name" | "username" | "year" | "diocese" | "parish" | "password" | "done";
interface Parish { id: string; name: string; level: string }

/** Friendly, chat-style sign-up: one light question at a time. */
export function SignupChat({ dioceses }: { dioceses: { id: string; name: string }[] }) {
  const [step, setStep] = useState<Step>("name");
  const [msgs, setMsgs] = useState<Msg[]>([{ from: "bot", text: "Hello and welcome! 💙 What's your first name?" }]);
  const [data, setData] = useState({ displayName: "", username: "", birthYear: "", dioceseId: "", unitId: "", parishName: "", password: "" });
  const [input, setInput] = useState("");
  const [parishes, setParishes] = useState<Parish[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [state, action, pending] = useActionState(signupAction, null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); inputRef.current?.focus(); }, [msgs, step]);
  useEffect(() => { if (state?.error) { setMsgs((m) => [...m, { from: "bot", text: `Hmm: ${state.error}` }]); setStep(state.error.toLowerCase().includes("username") ? "username" : "password"); } }, [state]);

  const say = (me: string, bot: string, next: Step) => { setMsgs((m) => [...m, { from: "me", text: me }, { from: "bot", text: bot }]); setStep(next); setInput(""); setErr(null); };

  async function loadParishes(dioceseId: string) {
    const r = await fetch(`/api/units/parishes?diocese=${dioceseId}`);
    setParishes(r.ok ? await r.json() : []);
  }

  function submitText() {
    const v = input.trim();
    if (step === "name") {
      if (!v || v.length > 40 || /\d{5,}|@/.test(v)) return setErr("Just your first name, please.");
      setData((d) => ({ ...d, displayName: v }));
      return say(v, `Lovely to meet you, ${v}! Pick a username for signing in. Lowercase letters and numbers, no phone numbers please.`, "username");
    }
    if (step === "username") {
      const u = v.toLowerCase();
      if (!/^[a-z0-9_.]{3,24}$/.test(u)) return setErr("3–24 characters: lowercase letters, numbers, dot or underscore.");
      if (/\d{6,}/.test(u) || /@/.test(u)) return setErr("Please don't use a phone number or email in your username.");
      setData((d) => ({ ...d, username: u }));
      return say(u, "Great choice! What year were you born? (We keep this private. It just helps us keep everyone safe.)", "year");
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
          <div key={i} className={`flex ${m.from === "me" ? "justify-end" : "justify-start"}`}>
            <p className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${m.from === "me" ? "rounded-br-md bg-marian text-white" : "rounded-bl-md bg-mist text-navy"}`}>{m.text}</p>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <div className="mt-4 border-t border-sky/40 pt-4">
        {step === "diocese" ? (
          <div>
            <label className="label" htmlFor="sd">Your diocese</label>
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
            <label className="label" htmlFor="sp">Choose your parish or station</label>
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
              <button className="btn-primary">Send</button>
            </form>
          </div>
        ) : step !== "done" ? (
          <form onSubmit={(e) => { e.preventDefault(); submitText(); }} className="flex gap-2">
            <label htmlFor="chat-in" className="sr-only">Your answer</label>
            <input id="chat-in" ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} className="input"
              type={step === "password" ? "password" : step === "year" ? "number" : "text"} inputMode={step === "year" ? "numeric" : undefined}
              autoComplete={step === "password" ? "new-password" : step === "username" ? "username" : step === "name" ? "given-name" : "off"}
              autoCapitalize={step === "username" ? "none" : undefined}
              placeholder={step === "parish" ? "Your parish name" : step === "year" ? "e.g. 2010" : "Type here…"} />
            <button className="btn-primary" disabled={pending}>Send</button>
          </form>
        ) : null}
        {err && <p role="alert" className="mt-2 text-sm text-red-700">{err}</p>}
        <p className="mt-3 text-xs muted">By joining you agree to our <a href="/privacy">privacy and safeguarding rules</a>. No public profiles; only your first name and parish are shown.</p>
      </div>

      <form ref={formRef} action={action} hidden>
        {Object.entries(data).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} readOnly />)}
      </form>
    </div>
  );
}

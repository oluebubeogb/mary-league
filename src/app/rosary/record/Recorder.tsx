"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { MenuLanguage } from "@/lib/rosary";
import { HandHeart as LiHandHeart, Globe as LiGlobe, MapPin as LiMapPin, Mic, Square, Send, Check, Clock, Upload } from "lucide-react";

type T = { key: string; title: string; text: string; state: "done" | "waiting" | null };

export function Recorder({ texts, languages, initialLang, unit, units }: {
  texts: Record<string, T[]>; languages: MenuLanguage[]; initialLang: string;
  unit: { id: string; name: string }; units: { id: string; name: string; level: string }[];
}) {
  const router = useRouter();
  const [lang, setLang] = useState(initialLang);
  const list = useMemo(() => texts[lang] ?? [], [texts, lang]);
  const [key, setKey] = useState(list.find((t) => !t.state)?.key ?? list[0]?.key);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const chunks = useRef<Blob[]>([]);
  const cur = list.find((t) => t.key === key);
  const preview = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function start() {
    setStatus(null); setBlob(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const r = new MediaRecorder(stream);
      chunks.current = [];
      r.ondataavailable = (e) => chunks.current.push(e.data);
      r.onstop = () => { setBlob(new Blob(chunks.current, { type: r.mimeType })); stream.getTracks().forEach((t) => t.stop()); };
      r.start(); setRec(r);
    } catch { setStatus("We couldn't use the microphone. Allow microphone access and try again."); }
  }
  function stop() { rec?.stop(); setRec(null); }
  async function send() {
    if (!blob || !key) return;
    setStatus("Uploading…");
    const fd = new FormData();
    fd.append("language", lang); fd.append("prayerKey", key); fd.append("unitId", unit.id); fd.append("consent", consent ? "1" : "0"); fd.append("file", blob, blob instanceof File ? blob.name : "recording.webm");
    const r = await fetch("/api/rosary/audio", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    setStatus(r.ok ? `Thank you! Your recording was sent to the admins of ${unit.name} to listen to. 🙏` : j.error ?? "Upload failed.");
    if (r.ok) { setBlob(null); router.refresh(); }
  }
  return (
    <div className="card mt-6 space-y-4 p-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className="label icon-label" htmlFor="ru"><span className="icon-chip" aria-hidden="true"><LiMapPin /></span>For</label>
          <select id="ru" className="input" value={unit.id} onChange={(e) => router.push(`/rosary/record?unit=${e.target.value}&lang=${lang}`)}>{units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
        <div><label className="label icon-label" htmlFor="rl"><span className="icon-chip" aria-hidden="true"><LiGlobe /></span>Language</label>
          <select id="rl" className="input" value={lang} onChange={(e) => { setLang(e.target.value); setKey((texts[e.target.value] ?? [])[0]?.key); }}>{languages.map((l) => <option key={l.code} value={l.code}>{l.parentCode ? `\u2003${l.label}` : l.label}</option>)}</select></div>
        <div><label className="label icon-label" htmlFor="rk"><span className="icon-chip" aria-hidden="true"><LiHandHeart /></span>Prayer</label>
          <select id="rk" className="input" value={key} onChange={(e) => setKey(e.target.value)}>{list.map((t) => <option key={t.key} value={t.key}>{t.title}{t.state === "done" ? " ✓" : t.state === "waiting" ? " (waiting)" : ""}</option>)}</select></div>
      </div>
      {cur?.state && <p className="flex items-center gap-1.5 text-sm text-navy/70">{cur.state === "done" ? <><Check className="h-4 w-4 text-green-700" aria-hidden="true" />{unit.name} already has this prayer. A new recording can replace it after review.</> : <><Clock className="h-4 w-4 text-amber-700" aria-hidden="true" />A recording of this prayer is waiting for review.</>}</p>}
      {cur && <div className="rounded-xl bg-mist p-4"><p className="font-semibold">{cur.title}</p><p className="mt-2 whitespace-pre-line font-serif text-xl leading-relaxed">{cur.text}</p></div>}
      <div className="flex flex-wrap items-center gap-2">
        {rec ? <button className="btn-danger" onClick={stop}><Square className="h-4 w-4" aria-hidden="true" />Stop</button> : <button className="btn-primary" onClick={start}><Mic className="h-4 w-4" aria-hidden="true" />{blob ? "Record again" : "Start recording"}</button>}
        {rec && <span className="chip-warn animate-pulse">Recording…</span>}
        {!rec && (
          <label className="btn-soft cursor-pointer"><Upload className="h-4 w-4" aria-hidden="true" />Upload a recording
            <input type="file" accept="audio/*" className="sr-only" data-testid="audio-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setStatus(null); setBlob(f); } e.target.value = ""; }} />
          </label>
        )}
      </div>
      {blob && preview && (
        <div className="space-y-3">
          <audio controls src={preview} className="w-full" />
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" /> I agree that my voice can be used in the Mary League rosary for {unit.name}, credited by my first name.</label>
          <button className="btn-primary" onClick={send} disabled={!consent}><Send className="h-4 w-4" aria-hidden="true" />Send recording</button>
        </div>
      )}
      {status && <p role="status" className="text-sm">{status}</p>}
    </div>
  );
}

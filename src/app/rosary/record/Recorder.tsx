"use client";
import { useRef, useState } from "react";
import { LANGUAGES } from "@/lib/rosary";
import { HandHeart as LiHandHeart, Languages as LiLanguages } from "lucide-react";

type T = { key: string; title: string; text: string; hasAudio: boolean };

export function Recorder({ texts }: { texts: Record<string, T[]> }) {
  const [lang, setLang] = useState("ig");
  const list = texts[lang] ?? [];
  const [key, setKey] = useState(list.find((t) => !t.hasAudio)?.key ?? list[0]?.key);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const chunks = useRef<Blob[]>([]);
  const cur = list.find((t) => t.key === key);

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
    fd.append("language", lang); fd.append("prayerKey", key); fd.append("consent", consent ? "1" : "0"); fd.append("file", blob, "recording.webm");
    const r = await fetch("/api/rosary/audio", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    setStatus(r.ok ? "Thank you! Your recording was sent for review. 🙏" : j.error ?? "Upload failed.");
    if (r.ok) setBlob(null);
  }
  return (
    <div className="card mt-6 space-y-4 p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label icon-label" htmlFor="rl"><span className="icon-chip" aria-hidden="true"><LiLanguages /></span>Language</label>
          <select id="rl" className="input" value={lang} onChange={(e) => { setLang(e.target.value); setKey((texts[e.target.value] ?? [])[0]?.key); }}>{LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</select></div>
        <div><label className="label icon-label" htmlFor="rk"><span className="icon-chip" aria-hidden="true"><LiHandHeart /></span>Prayer</label>
          <select id="rk" className="input" value={key} onChange={(e) => setKey(e.target.value)}>{list.map((t) => <option key={t.key} value={t.key}>{t.title}{t.hasAudio ? " ✓" : ""}</option>)}</select></div>
      </div>
      {cur && <div className="rounded-xl bg-mist p-4"><p className="font-semibold">{cur.title}</p><p className="mt-2 whitespace-pre-line font-serif text-xl leading-relaxed">{cur.text}</p></div>}
      <div className="flex flex-wrap items-center gap-2">
        {rec ? <button className="btn-danger" onClick={stop}>■ Stop</button> : <button className="btn-primary" onClick={start}>● {blob ? "Record again" : "Start recording"}</button>}
        {rec && <span className="chip-warn animate-pulse">Recording…</span>}
      </div>
      {blob && (
        <div className="space-y-3">
          <audio controls src={URL.createObjectURL(blob)} className="w-full" />
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" /> I agree that my voice can be used in the Mary League rosary, credited by my first name.</label>
          <button className="btn-primary" onClick={send} disabled={!consent}>Send recording</button>
        </div>
      )}
      {status && <p role="status" className="text-sm">{status}</p>}
    </div>
  );
}

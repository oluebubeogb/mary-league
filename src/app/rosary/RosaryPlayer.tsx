"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LANGUAGES, MYSTERY_SETS, MYSTERY_SET_LABEL, buildSequence, mysteriesForDay, type Lang, type MysterySet, type RosaryBundle } from "@/lib/rosary";
import { Languages as LiLanguages, Sparkles as LiSparkles } from "lucide-react";

const STORE = "mlg-rosary";
type Saved = { lang: Lang; set: MysterySet; i: number; day: string; auto: boolean; size: number };

function todayKey() { return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" }); }
function todayDow() { return new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Lagos" })).getDay(); }

export function RosaryPlayer({ initial }: { initial: RosaryBundle }) {
  const [lang, setLang] = useState<Lang>("en");
  const [set, setSet] = useState<MysterySet>(() => mysteriesForDay(todayDow()));
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(false);
  const [size, setSize] = useState(22);
  const [bundles, setBundles] = useState<Record<string, RosaryBundle>>({ en: initial });
  const [offline, setOffline] = useState<Record<string, "no" | "saving" | "yes">>({});
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const loaded = useRef(false);

  const steps = useMemo(() => buildSequence(set), [set]);
  const step = steps[Math.min(i, steps.length - 1)];
  const bundle = bundles[lang] ?? bundles.en;
  const t = bundle.texts[step.key] ?? bundles.en.texts[step.key];
  const audio = bundle.audio[step.key];

  // Restore progress (resumes where she stopped today).
  useEffect(() => {
    try {
      const s: Saved = JSON.parse(localStorage.getItem(STORE) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore saved progress from localStorage after mount
      if (s) { setLang(s.lang); setAuto(s.auto); setSize(s.size || 22); if (s.day === todayKey()) { setSet(s.set); setI(s.i); } }
    } catch {}
    loaded.current = true;
    (async () => {
      const st: Record<string, "no" | "yes"> = {};
      for (const l of LANGUAGES) st[l.code] = localStorage.getItem(`mlg-offline-${l.code}`) ? "yes" : "no";
      setOffline(st);
    })();
  }, []);
  useEffect(() => { if (loaded.current) localStorage.setItem(STORE, JSON.stringify({ lang, set, i, day: todayKey(), auto, size } satisfies Saved)); }, [lang, set, i, auto, size]);

  useEffect(() => {
    if (bundles[lang]) return;
    fetch(`/api/rosary/bundle?lang=${lang}`).then((r) => r.json()).then((b: RosaryBundle) => setBundles((x) => ({ ...x, [lang]: b }))).catch(() => {});
  }, [lang, bundles]);

  const go = useCallback((n: number) => setI(Math.max(0, Math.min(steps.length - 1, n))), [steps.length]);

  // Audio: play the clip for this step; when it ends, auto-advance if on.
  useEffect(() => {
    const el = audioRef.current; if (!el) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- keep UI in sync with the <audio> element
    if (!audio) { el.removeAttribute("src"); el.load(); setPlaying(false); return; }
    const src = el.canPlayType("audio/ogg; codecs=opus") ? audio.ogg : audio.m4a;
    if (el.getAttribute("src") !== src) { el.src = src; el.load(); }
    if (auto) el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }, [audio, i, auto]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "SELECT") return;
      if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); go(i + 1); }
      if (e.key === "ArrowLeft") go(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [i, go]);

  async function makeOffline(l: Lang) {
    setOffline((o) => ({ ...o, [l]: "saving" }));
    try {
      const r = await fetch(`/api/rosary/bundle?lang=${l}`);
      const b: RosaryBundle = await r.clone().json();
      const c = await caches.open("mlg-rosary");
      await c.put(`/api/rosary/bundle?lang=${l}`, r);
      await c.add("/rosary").catch(() => {});
      const ac = await caches.open("mlg-audio");
      const canOgg = !!audioRef.current?.canPlayType("audio/ogg; codecs=opus");
      for (const a of Object.values(b.audio)) await ac.add(canOgg ? a.ogg : a.m4a).catch(() => {});
      localStorage.setItem(`mlg-offline-${l}`, b.version);
      setOffline((o) => ({ ...o, [l]: "yes" }));
    } catch { setOffline((o) => ({ ...o, [l]: "no" })); }
  }

  const decade = step.decade;
  const progress = Math.round(((i + 1) / steps.length) * 100);
  const hailMarys = steps.filter((s, idx) => s.decade === decade && s.key === "hail_mary" && idx <= steps.length).length;
  const beadCount = decade >= 1 && decade <= 5 ? 10 : decade === 0 ? 3 : 0;
  const currentBead = step.key === "hail_mary" ? step.bead ?? 0 : (() => { const prev = steps.slice(0, i).filter((s) => s.decade === decade && s.key === "hail_mary"); return prev.length; })();
  void hailMarys;

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div><label className="label icon-label" htmlFor="r-lang"><span className="icon-chip" aria-hidden="true"><LiLanguages /></span>Language</label>
          <select id="r-lang" className="input w-auto" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}{l.code !== "en" ? ` (${l.name})` : ""}</option>)}
          </select></div>
        <div><label className="label icon-label" htmlFor="r-set"><span className="icon-chip" aria-hidden="true"><LiSparkles /></span>Mysteries</label>
          <select id="r-set" className="input w-auto" value={set} onChange={(e) => { setSet(e.target.value as MysterySet); setI(0); }}>
            {MYSTERY_SETS.map((s) => <option key={s} value={s}>{MYSTERY_SET_LABEL[s]}{s === mysteriesForDay(todayDow()) ? " (today)" : ""}</option>)}
          </select></div>
        <div className="ml-auto flex items-center gap-1" aria-label="Text size">
          <button type="button" className="btn-ghost btn-sm" onClick={() => setSize((s) => Math.max(16, s - 2))} aria-label="Smaller text">A−</button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setSize((s) => Math.min(34, s + 2))} aria-label="Larger text">A+</button>
        </div>
      </div>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-powder" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Rosary progress">
        <div className="h-full bg-marian transition-all" style={{ width: `${progress}%` }} />
      </div>
      <p className="mt-1 text-xs muted">{decade === 0 ? "Introduction" : decade === 6 ? "Closing prayers" : `Decade ${decade} of 5`} · step {i + 1} of {steps.length}</p>

      {/* Decade bead ring: tap a bead to jump to it */}
      <div className="mt-5 flex justify-center">
        <svg viewBox="0 0 240 240" className="h-48 w-48 sm:h-56 sm:w-56" role="group" aria-label="Beads">
          <circle cx="120" cy="120" r="92" fill="none" stroke="#A9C8E8" strokeWidth="2" />
          {Array.from({ length: Math.max(beadCount, 1) }).map((_, b) => {
            if (!beadCount) return null;
            const ang = (b / beadCount) * Math.PI * 2 - Math.PI / 2;
            const x = 120 + 92 * Math.cos(ang), y = 120 + 92 * Math.sin(ang);
            const done = b + 1 < currentBead || (b + 1 === currentBead && step.key !== "hail_mary");
            const on = step.key === "hail_mary" && step.bead === b + 1;
            const target = steps.findIndex((s) => s.decade === decade && s.key === "hail_mary" && s.bead === b + 1);
            return (
              <g key={b} onClick={() => target >= 0 && go(target)} style={{ cursor: "pointer" }} role="button" aria-label={`Hail Mary ${b + 1}`} tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" && target >= 0) go(target); }}>
                <circle cx={x} cy={y} r={on ? 13 : 10} fill={on ? "#C9A227" : done ? "#2F62B0" : "#fff"} stroke="#2F62B0" strokeWidth="2.5" />
              </g>
            );
          })}
          <text x="120" y="112" textAnchor="middle" fontFamily="Georgia,serif" fontSize="15" fill="#1B2A41">{step.key === "hail_mary" ? `${step.bead}` : "✝"}</text>
          <text x="120" y="135" textAnchor="middle" fontSize="11" fill="#1B2A41" opacity="0.6">{step.kind === "mystery" ? MYSTERY_SET_LABEL[set] : step.key === "hail_mary" ? `of ${beadCount}` : ""}</text>
        </svg>
      </div>

      <section className="card mt-4 p-5 sm:p-8" aria-live="polite">
        <p className="text-xs font-bold uppercase tracking-wider text-marian">{step.label}</p>
        <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">{t?.title}</h1>
        {t?.isDraft && <p className="mt-1"><span className="chip-warn" title={t.source ?? ""}>Draft translation</span></p>}
        <p className="mt-4 whitespace-pre-line font-serif text-navy" style={{ fontSize: size, lineHeight: 1.55 }}>{t?.text}</p>
        {step.kind === "mystery" && t?.meditation && <p className="mt-4 rounded-xl bg-mist p-3 italic">{t.meditation}</p>}
      </section>

      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" className="btn-soft" onClick={() => go(i - 1)} disabled={i === 0}>← Back</button>
        <div className="flex items-center gap-2">
          <audio ref={audioRef} preload="none" onEnded={() => { setPlaying(false); if (auto) go(i + 1); }} onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)} />
          {audio ? (
            <button type="button" className="btn-soft" onClick={() => { const el = audioRef.current!; if (el.paused) { el.play().catch(() => {}); } else el.pause(); }} aria-label={playing ? "Pause audio" : "Play audio"}>
              {playing ? "❚❚" : "▶"} <span className="text-xs">{audio.source === "tts" ? "computer voice" : audio.credit ? `voice: ${audio.credit}` : ""}</span>
            </button>
          ) : <span className="text-xs muted">No audio yet</span>}
        </div>
        <button type="button" className="btn-primary" onClick={() => go(i + 1)} disabled={i === steps.length - 1}>Next →</button>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Play audio and move on automatically</label>
        <button type="button" className="btn-ghost btn-sm" onClick={() => setI(0)}>Start again</button>
      </div>

      <div className="mt-6 rounded-2xl border border-sky/50 bg-white p-4">
        <p className="font-semibold">Pray without data</p>
        <p className="text-sm muted">Save texts and audio for a language on this phone.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {LANGUAGES.map((l) => (
            <button key={l.code} type="button" className={offline[l.code] === "yes" ? "chip bg-green-100 text-green-900" : "btn-soft btn-sm"} onClick={() => makeOffline(l.code)} disabled={offline[l.code] === "saving"}>
              {offline[l.code] === "yes" ? `✓ ${l.name} saved` : offline[l.code] === "saving" ? `Saving ${l.name}…` : `Save ${l.name}`}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

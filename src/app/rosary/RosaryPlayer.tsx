"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { MYSTERY_SETS, MYSTERY_SET_LABEL, buildBeads, buildSequence, mysteriesForDay, type MenuLanguage, type MysterySet, type RosaryBundle } from "@/lib/rosary";
import { BeadStrip } from "@/components/rosary/BeadStrip";
import { ChevronDown, ChevronLeft, ChevronRight, Globe, MapPin, Mic, Pause, Play, RotateCcw, Sparkles, WifiOff, Check } from "lucide-react";

const STORE = "mlg-rosary";
type Saved = { lang: string; set: MysterySet; i: number; day: string; auto: boolean; size: number; chosenLang?: boolean; chosenSet?: boolean };

function todayKey() { return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" }); }
function todayDow() { return new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Lagos" })).getDay(); }
const bundleUrl = (lang: string, unitId?: string | null) => `/api/rosary/bundle?lang=${encodeURIComponent(lang)}${unitId ? `&unit=${unitId}` : ""}`;

/** A text control (icon + label + chevron) with a hidden native <select> on top. */
function PickChip({ icon, value, label, attention, children, onChange, id }: { icon: React.ReactNode; value: string; label: string; attention: boolean; children: React.ReactNode; onChange: (v: string) => void; id: string }) {
  return (
    <span className={`pick-chip ${attention ? "pick-chip-attn" : ""}`}>
      <span className="pick-chip-icon" aria-hidden="true">{icon}</span>
      <span className="pick-chip-text">{label}</span>
      <ChevronDown className="pick-chip-caret" aria-hidden="true" />
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="pick-chip-select">{children}</select>
    </span>
  );
}

export function RosaryPlayer({ initial, languages, unit, recordHref }: {
  initial: RosaryBundle; languages: MenuLanguage[]; unit: { id: string; name: string; level: string } | null; recordHref: string | null;
}) {
  const [lang, setLang] = useState("en");
  const [set, setSet] = useState<MysterySet>(() => mysteriesForDay(todayDow()));
  const [i, setI] = useState(0);
  const [dir, setDir] = useState<"next" | "prev">("next");
  const [auto, setAuto] = useState(false);
  const [size, setSize] = useState(22);
  const [chosenLang, setChosenLang] = useState(false);
  const [chosenSet, setChosenSet] = useState(false);
  const unitId = unit?.id ?? null;
  const [bundles, setBundles] = useState<Record<string, RosaryBundle>>({ [`en|${unitId ?? ""}`]: initial });
  const [offline, setOffline] = useState<Record<string, "no" | "saving" | "yes">>({});
  const [playing, setPlaying] = useState(false);
  const [dx, setDx] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const loaded = useRef(false);
  const drag = useRef<{ x: number; y: number; id: number; on: boolean } | null>(null);

  const steps = useMemo(() => buildSequence(set), [set]);
  const beads = useMemo(() => buildBeads(steps), [steps]);
  const step = steps[Math.min(i, steps.length - 1)];
  const bkey = `${lang}|${unitId ?? ""}`;
  const bundle = bundles[bkey] ?? initial;
  const t = bundle.texts[step.key] ?? initial.texts[step.key];
  const audio = bundle.audio[step.key];
  const langLabel = languages.find((l) => l.code === lang)?.label ?? "English";

  // Restore progress (resumes where she stopped today).
  useEffect(() => {
    try {
      const s: Saved = JSON.parse(localStorage.getItem(STORE) ?? "null");
      if (s) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- restore saved progress from localStorage after mount
        if (languages.some((l) => l.code === s.lang)) setLang(s.lang);
        setAuto(s.auto); setSize(s.size || 22); setChosenLang(!!s.chosenLang); setChosenSet(!!s.chosenSet);
        if (s.day === todayKey()) { setSet(s.set); setI(s.i); }
      }
    } catch {}
    loaded.current = true;
    const st: Record<string, "no" | "yes"> = {};
    for (const l of languages) st[l.code] = localStorage.getItem(`mlg-offline-${l.code}-${unitId ?? "all"}`) ? "yes" : "no";
    setOffline(st);
  }, [languages, unitId]);
  useEffect(() => { if (loaded.current) localStorage.setItem(STORE, JSON.stringify({ lang, set, i, day: todayKey(), auto, size, chosenLang, chosenSet } satisfies Saved)); }, [lang, set, i, auto, size, chosenLang, chosenSet]);

  useEffect(() => {
    if (bundles[bkey]) return;
    fetch(bundleUrl(lang, unitId)).then((r) => r.json()).then((b: RosaryBundle) => { if (b.texts) setBundles((x) => ({ ...x, [bkey]: b })); }).catch(() => {});
  }, [bkey, lang, unitId, bundles]);

  const go = useCallback((n: number) => {
    setI((cur) => { const next = Math.max(0, Math.min(steps.length - 1, n)); setDir(next >= cur ? "next" : "prev"); return next; });
  }, [steps.length]);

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
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.getAttribute?.("role") === "button") return;
      if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); go(i + 1); }
      if (e.key === "ArrowLeft") go(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [i, go]);

  // Swipe the prayer card left/right (touch, pen or mouse drag); vertical scrolling still works. No on-screen hint.
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button, a, select, input")) return;
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    const mx = e.clientX - d.x, my = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(my) > 12 && Math.abs(my) > Math.abs(mx)) { drag.current = null; return; }
      if (Math.abs(mx) < 10) return;
      d.on = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    const atEdge = (mx > 0 && i === 0) || (mx < 0 && i === steps.length - 1);
    setDx(atEdge ? mx * 0.25 : mx);
  };
  const onPointerEnd = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null;
    if (!d || !d.on) { setDx(0); return; }
    const mx = e.clientX - d.x;
    const w = (e.currentTarget as HTMLElement).clientWidth;
    if (mx < -Math.min(80, w * 0.2)) go(i + 1); else if (mx > Math.min(80, w * 0.2)) go(i - 1);
    setDx(0);
  };

  async function makeOffline(l: string) {
    setOffline((o) => ({ ...o, [l]: "saving" }));
    try {
      const url = bundleUrl(l, unitId);
      const r = await fetch(url);
      const b: RosaryBundle = await r.clone().json();
      const c = await caches.open("mlg-rosary");
      await c.put(url, r);
      await c.add(location.pathname).catch(() => {});
      const ac = await caches.open("mlg-audio");
      const canOgg = !!audioRef.current?.canPlayType("audio/ogg; codecs=opus");
      for (const a of Object.values(b.audio)) await ac.add(canOgg ? a.ogg : a.m4a).catch(() => {});
      localStorage.setItem(`mlg-offline-${l}-${unitId ?? "all"}`, b.version);
      setOffline((o) => ({ ...o, [l]: "yes" }));
    } catch { setOffline((o) => ({ ...o, [l]: "no" })); }
  }

  const decade = step.decade;
  const progress = Math.round(((i + 1) / steps.length) * 100);
  const today = mysteriesForDay(todayDow());
  const voice = audio ? (audio.source === "tts" ? "Computer voice" : [audio.credit && `Voice: ${audio.credit}`, audio.unitName].filter(Boolean).join(" · ")) : null;

  return (
    <div className="rosary">
      {/* Line 3: language, mysteries and text size in one quiet row */}
      <div className="rosary-controls flex flex-wrap items-center gap-1.5 sm:gap-2" aria-label="Rosary options">
        <PickChip id="r-lang" icon={<Globe />} value={lang} label={langLabel} attention={!chosenLang} onChange={(v) => { setLang(v); setChosenLang(true); }}>
          {languages.map((l) => <option key={l.code} value={l.code}>{l.parentCode ? `\u2003${l.label}` : l.label}{l.native && l.native !== l.label && !l.parentCode ? ` · ${l.native}` : ""}</option>)}
        </PickChip>
        <PickChip id="r-set" icon={<Sparkles />} value={set} label={MYSTERY_SET_LABEL[set]} attention={!chosenSet} onChange={(v) => { setSet(v as MysterySet); setI(0); setChosenSet(true); }}>
          {MYSTERY_SETS.map((s) => <option key={s} value={s}>{MYSTERY_SET_LABEL[s]}{s === today ? " (today)" : ""}</option>)}
        </PickChip>
        <span className="ml-auto inline-flex items-center" role="group" aria-label="Text size">
          <button type="button" className="size-btn" onClick={() => setSize((s) => Math.max(16, s - 2))} aria-label="Smaller text">A<span className="text-[.7em]">−</span></button>
          <button type="button" className="size-btn text-lg" onClick={() => setSize((s) => Math.min(34, s + 2))} aria-label="Larger text">A<span className="text-[.7em]">+</span></button>
        </span>
      </div>

      {/* Line 4: progress */}
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-powder" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Rosary progress">
        <div className="h-full bg-marian transition-all" style={{ width: `${progress}%` }} />
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs muted">
        <span>{decade === 0 ? "Introduction" : decade === 6 ? "Closing prayers" : `Decade ${decade} of 5`} · step {i + 1} of {steps.length}</span>
        {unit && <span className="inline-flex items-center gap-1 font-semibold text-marian"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />Voices of {unit.name}</span>}
      </div>

      {/* The rosary, laid straight */}
      <div className="bead-wrap mt-3"><BeadStrip beads={beads} step={i} onJump={go} /></div>

      {/* Prayer card: swipe left for the next prayer, right to go back. Buttons below do the same. No hint text. */}
      <section className="rosary-card card relative mt-3 overflow-hidden p-0" aria-live="polite"
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}
        style={{ touchAction: "pan-y" }}>
        <div className={`p-5 sm:p-8 ${dx ? "" : "transition-transform duration-300"}`} style={{ transform: dx ? `translateX(${dx}px) rotate(${dx / 60}deg)` : undefined, opacity: dx ? Math.max(0.4, 1 - Math.abs(dx) / 500) : undefined }}>
          <div key={`${set}-${i}`} className={dir === "next" ? "slide-in-right" : "slide-in-left"}>
            <p className="text-xs font-bold uppercase tracking-wider text-marian">{step.label}</p>
            <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">{t?.title}</h1>
            {t?.isDraft && <p className="mt-1"><span className="chip-warn" title={t.source ?? ""}>Draft translation</span></p>}
            <p className="mt-4 whitespace-pre-line font-serif text-navy" style={{ fontSize: size, lineHeight: 1.55 }}>{t?.text}</p>
            {step.kind === "mystery" && t?.meditation && <p className="mt-4 rounded-xl bg-mist p-3 italic">{t.meditation}</p>}
          </div>
        </div>
      </section>

      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" className="btn-soft" onClick={() => go(i - 1)} disabled={i === 0}><ChevronLeft className="h-4 w-4" aria-hidden="true" />Back</button>
        <div className="flex min-w-0 items-center gap-2">
          <audio ref={audioRef} preload="none" onEnded={() => { setPlaying(false); if (auto) go(i + 1); }} onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)} />
          {audio ? (
            <button type="button" className="btn-soft min-w-0" onClick={() => { const el = audioRef.current!; if (el.paused) { el.play().catch(() => {}); } else el.pause(); }} aria-label={playing ? "Pause audio" : "Play audio"}>
              {playing ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />} <span className="hidden truncate text-xs sm:inline">{voice}</span>
            </button>
          ) : <span className="text-xs muted">No audio yet</span>}
        </div>
        <button type="button" className="btn-primary" onClick={() => go(i + 1)} disabled={i === steps.length - 1}>Next<ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
      </div>
      {audio && voice && <p className="mt-2 text-center text-xs muted sm:hidden">{voice}</p>}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Play audio and move on automatically</label>
        <button type="button" className="btn-ghost btn-sm" onClick={() => { setDir("prev"); setI(0); }}><RotateCcw className="h-4 w-4" aria-hidden="true" />Start again</button>
      </div>

      {recordHref && (
        <Link href={recordHref} className="card card-lift mt-6 flex items-center gap-3 p-4 no-underline">
          <span className="icon-bubble" aria-hidden="true"><Mic /></span>
          <span className="min-w-0"><span className="block font-semibold text-navy">Lend your voice{unit ? ` for ${unit.name}` : ""}</span><span className="block text-sm muted">Record a prayer in {langLabel} so others here can pray along.</span></span>
          <ChevronRight className="ml-auto h-5 w-5 text-marian" aria-hidden="true" />
        </Link>
      )}

      <div className="mt-6 rounded-2xl bg-mist/60 p-4">
        <p className="flex items-center gap-2 font-semibold"><WifiOff className="h-4 w-4 text-marian" aria-hidden="true" />Pray without data</p>
        <p className="text-sm muted">Save texts and audio for a language on this phone.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {languages.map((l) => (
            <button key={l.code} type="button" className={offline[l.code] === "yes" ? "chip bg-green-100 text-green-900" : "btn-soft btn-sm"} onClick={() => makeOffline(l.code)} disabled={offline[l.code] === "saving"}>
              {offline[l.code] === "yes" ? <><Check className="h-3.5 w-3.5" aria-hidden="true" />{l.label} saved</> : offline[l.code] === "saving" ? `Saving ${l.label}…` : `Save ${l.label}`}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

"use client";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, Layers, MapPin, Search, SlidersHorizontal, Target, X } from "lucide-react";
import { UnitAvatar } from "@/components/ui/Avatar";
import { hrefForPicked } from "@/lib/nav";
import { useNav } from "./NavProvider";

interface Item { id: string; name: string; shortName: string | null; level: string; avatarImage: string | null; url: string; childCount: number; hint?: string | null }
interface Level { parent: Item & { parentId: string | null }; items: Item[] }

const LEVEL: Record<string, string> = { national: "Country", province: "Province", diocese: "Diocese", deanery: "Deanery", parish: "Parish", station: "Station" };
const CHILD_WORD: Record<string, string> = { national: "provinces", province: "dioceses", diocese: "deaneries", deanery: "parishes", parish: "stations" };

/**
 * The unit filter on the first header line: search every province, diocese, deanery, parish and
 * station, or browse down the tree. Its footer holds the "Only this level / Include levels below" choice.
 */
export function UnitFilter() {
  const { info, scope, setScope, rememberUnit, loading: navLoading } = useNav();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState<Level | null>(null);
  const [dir, setDir] = useState<"in" | "out">("in");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Item[] | null>(null);
  const [searching, setSearching] = useState(false);
  const cache = useRef(new Map<string, Level>());
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // On phones the panel is a bottom sheet rendered into <body> (the sticky header's blur would trap a fixed element).
  const isSheet = useSyncExternalStore(
    (cb) => { const m = window.matchMedia("(max-width: 639px)"); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia("(max-width: 639px)").matches,
    () => false,
  );

  const load = useCallback(async (parentId: string | null, d: "in" | "out") => {
    const key = parentId ?? "root";
    setDir(d);
    const hit = cache.current.get(key);
    if (hit) { setLevel(hit); return; }
    setBusy(true);
    try {
      const r = await fetch(`/api/units/browse${parentId ? `?parent=${parentId}` : ""}`);
      if (r.ok) { const j: Level = await r.json(); cache.current.set(key, j); setLevel(j); }
    } finally { setBusy(false); }
  }, []);

  // Open on the current unit's level so her own unit and its neighbours are in view.
  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      setQ(""); setResults(null);
      load(info.unit.level === "national" ? null : info.unit.parentId, "in");
      setTimeout(() => input.current?.focus({ preventScroll: true }), 60);
    }
  }

  // Close after navigating, on Escape, or on a click outside.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) { setLastPath(pathname); setOpen(false); }
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (wrap.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  // Debounced autosuggest.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    let gone = false;
    const t = setTimeout(async () => {
      setSearching(true);
      try { const r = await fetch(`/api/units/search?q=${encodeURIComponent(term)}`); const j: Item[] = r.ok ? await r.json() : []; if (!gone) setResults(j); }
      finally { if (!gone) setSearching(false); }
    }, 180);
    return () => { gone = true; clearTimeout(t); };
  }, [q]);

  function pick(it: Pick<Item, "url" | "name">) {
    rememberUnit(it.url, it.name);
    setOpen(false);
    const href = hrefForPicked(pathname, it.url);
    if (href) router.push(href + (scope === "this" ? "?scope=this" : ""));
    else router.refresh();
  }

  const label = info.unit.level === "national" ? "All of Nigeria" : info.unit.shortName ?? info.unit.name;
  const filtered = info.unit.level !== "national" || scope === "this";
  const aria = `Filter by place. Currently ${label}${scope === "below" ? " and levels below" : " only"}.`;
  const searchMode = q.trim().length >= 2;
  const list = searchMode ? results ?? [] : level?.items ?? [];

  const panel = (
    <>
      {open && <div className="filter-backdrop fixed inset-0 z-40 bg-navy/30 backdrop-blur-[1px] sm:hidden" aria-hidden="true" />}
    <div ref={panelRef} id={panelId} role="dialog" aria-label="Choose a province, diocese, deanery, parish or station" data-open={open}
      className="filter-panel fixed inset-x-0 bottom-0 z-50 flex max-h-[82vh] flex-col rounded-t-3xl border border-sky/50 bg-white shadow-[0_-12px_40px_rgba(27,42,65,0.18)]
                 sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:mt-2 sm:max-h-[min(34rem,78vh)] sm:w-[24rem] sm:rounded-2xl sm:shadow-[0_16px_44px_rgba(27,42,65,0.18)]">
      <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-sky/70 sm:hidden" aria-hidden="true" />
      <div className="flex items-center gap-2 px-3 pt-3">
        {!searchMode && level?.parent.level !== "national" && level ? (
          <button type="button" onClick={() => load(level.parent.parentId, "out")} className="icon-btn" aria-label="Back up one level"><ChevronLeft className="h-5 w-5" /></button>
        ) : <span className="icon-btn pointer-events-none text-marian" aria-hidden="true"><MapPin className="h-5 w-5" /></span>}
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-marian/70">{searchMode ? "Search" : level ? (LEVEL[level.parent.level] ?? "") : "Loading"}</p>
          <p className="truncate font-serif text-lg font-semibold leading-tight text-navy">{searchMode ? `“${q.trim()}”` : level?.parent.name ?? "…"}</p>
        </div>
        <button type="button" onClick={() => setOpen(false)} className="icon-btn" aria-label="Close"><X className="h-5 w-5" /></button>
      </div>
      <div className="px-3 pt-3">
        <label className="relative block">
          <span className="sr-only">Search places</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-marian/70" aria-hidden="true" />
          <input ref={input} type="search" value={q} onChange={(e) => { setQ(e.target.value); if (e.target.value.trim().length < 2) setResults(null); }}
            placeholder="Search a parish, diocese, deanery…" className="input py-2! pl-9!" autoComplete="off" aria-controls={`${panelId}-list`} />
          {searching && <span className="absolute right-3 top-1/2 -translate-y-1/2"><span className="spinner" aria-hidden="true" /></span>}
        </label>
      </div>

      <div className="relative mt-2 min-h-[10rem] flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
        {busy && !searchMode ? (
          <ul className="space-y-1 p-1" aria-label="Loading">{[0, 1, 2, 3, 4].map((i) => <li key={i} className="skeleton h-12 rounded-xl" style={{ animationDelay: `${i * 80}ms` }} />)}</ul>
        ) : (
          <ul id={`${panelId}-list`} key={searchMode ? `s-${q}` : level?.parent.id ?? "x"} className={`space-y-0.5 p-1 ${searchMode ? "fade-in" : dir === "in" ? "slide-in-right" : "slide-in-left"}`}>
            {!searchMode && level && (
              <li>
                <button type="button" onClick={() => pick(level.parent)} className={`filter-row filter-row-all ${level.parent.id === info.unit.id ? "is-on" : ""}`}>
                  <UnitAvatar unit={level.parent} size={34} />
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block truncate font-semibold">{level.parent.level === "national" ? "All of Nigeria" : `All of ${level.parent.shortName ?? level.parent.name}`}</span>
                    <span className="block text-xs text-navy/60">{level.items.length ? `${level.items.length} ${CHILD_WORD[level.parent.level] ?? "places"}` : LEVEL[level.parent.level]}</span>
                  </span>
                  {level.parent.id === info.unit.id && <Check className="h-4 w-4 text-marian" aria-label="Selected" />}
                </button>
              </li>
            )}
            {list.map((it, i) => (
              <li key={it.id} className="filter-li flex items-center gap-1" style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }}>
                <button type="button" onClick={() => pick(it)} className={`filter-row min-w-0 flex-1 ${it.id === info.unit.id ? "is-on" : ""}`}>
                  <UnitAvatar unit={it} size={34} />
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block truncate font-semibold">{it.name}</span>
                    <span className="block truncate text-xs text-navy/60">{LEVEL[it.level]}{it.hint ? ` · ${it.hint}` : ""}</span>
                  </span>
                  {it.id === info.unit.id && <Check className="h-4 w-4 shrink-0 text-marian" aria-label="Selected" />}
                </button>
                {it.childCount > 0 && (
                  <button type="button" onClick={() => { setQ(""); setResults(null); load(it.id, "in"); }} className="drill-btn" aria-label={`Show ${CHILD_WORD[it.level] ?? "places"} in ${it.name}`}>
                    <span className="text-xs font-bold">{it.childCount}</span><ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
            {searchMode && results && !results.length && !searching && <li className="px-3 py-6 text-center text-sm text-navy/60">No place called “{q.trim()}” yet.</li>}
            {!searchMode && level && !level.items.length && <li className="px-3 py-4 text-center text-sm text-navy/60">Nothing listed under {level.parent.name} yet.</li>}
          </ul>
        )}
      </div>

      <div className="border-t border-sky/40 bg-mist/50 p-2 pb-[max(.5rem,env(safe-area-inset-bottom))] sm:rounded-b-2xl">
        <div role="radiogroup" aria-label="What to show" className="grid grid-cols-2 gap-1 rounded-full bg-white p-1 shadow-inner ring-1 ring-sky/40">
          <button type="button" role="radio" aria-checked={scope === "this"} onClick={() => setScope("this")} className={`scope-opt ${scope === "this" ? "is-on" : ""}`}><Target className="h-4 w-4" aria-hidden="true" />Only this level</button>
          <button type="button" role="radio" aria-checked={scope === "below"} onClick={() => setScope("below")} className={`scope-opt ${scope === "below" ? "is-on" : ""}`}><Layers className="h-4 w-4" aria-hidden="true" />Include levels below</button>
        </div>
      </div>
    </div>
    </>
  );

  return (
    <div ref={wrap} className="unit-filter relative shrink-0">
      <button ref={btn} type="button" onClick={toggle} aria-expanded={open} aria-controls={panelId} aria-haspopup="dialog"
        className={`filter-btn relative grid h-10 w-10 shrink-0 place-items-center rounded-full ${navLoading ? "opacity-70" : ""}`}
        aria-label={aria} title={aria}>
        <SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={2.1} aria-hidden="true" />
        {filtered ? <span className="filter-dot" aria-hidden="true" /> : null}
      </button>

      {isSheet ? createPortal(panel, document.body) : panel}
    </div>
  );
}

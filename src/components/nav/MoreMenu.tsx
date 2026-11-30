"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Newspaper, Images, HandHeart, Sparkles, Info, Wrench, Ellipsis, Check } from "lucide-react";
import { sectionHref } from "@/lib/nav";
import { useNav } from "./NavProvider";

export const DESKTOP_MORE_KEYS = new Set(["gallery", "prayers", "interests", "about"]);
export const MOBILE_MORE_KEYS = new Set(["news", "gallery", "interests", "about", "manage"]);

export function moreIsCurrent(current: string, sameUnit: boolean, keys: Set<string>) {
  if (!keys.has(current)) return false;
  return current === "interests" || sameUnit;
}

type Item = { key: string; label: string; href: string; Icon: typeof Images };

function useItems(variant: "dropdown" | "sheet") {
  const { base, info } = useNav();
  const showManage = info.canManage && info.base === base;
  const items: Item[] = variant === "sheet"
    ? [
        { key: "news", label: "News", href: sectionHref(base, "news"), Icon: Newspaper },
        { key: "gallery", label: "Gallery", href: sectionHref(base, "gallery"), Icon: Images },
        { key: "interests", label: "Interests", href: "/interests", Icon: Sparkles },
        { key: "about", label: "About", href: sectionHref(base, "about"), Icon: Info },
      ]
    : [
        { key: "gallery", label: "Gallery", href: sectionHref(base, "gallery"), Icon: Images },
        { key: "prayers", label: "Prayers", href: sectionHref(base, "prayers"), Icon: HandHeart },
        { key: "interests", label: "Interests", href: "/interests", Icon: Sparkles },
        { key: "about", label: "About", href: sectionHref(base, "about"), Icon: Info },
      ];
  const manage: Item | null = variant === "sheet" && showManage
    ? { key: "manage", label: "Manage", href: sectionHref(base, "manage"), Icon: Wrench }
    : null;
  return { items, manage, all: manage ? [...items, manage] : items, keys: variant === "sheet" ? MOBILE_MORE_KEYS : DESKTOP_MORE_KEYS };
}

/**
 * "More" on desktop line 2 (dropdown) and in the phone tab bar (bottom sheet).
 * Desktop holds Gallery, Prayers, Interests and About. The phone sheet also holds
 * News, and Manage for admins of the unit in view (never for plain members).
 */
export function MoreMenu({ current, sameUnit, variant }: { current: string; sameUnit: boolean; variant: "dropdown" | "sheet" }) {
  const { items, manage, all, keys } = useItems(variant);
  const itemOn = (key: string) => key === current && (key === "interests" || sameUnit);
  const active = moreIsCurrent(current, sameUnit, keys);
  const sheet = variant === "sheet";

  const routeKey = `${current}`;
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState(routeKey);
  const [hi, setHi] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  if (route !== routeKey) {
    setRoute(routeKey);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (btn.current?.contains(t)) return;
      if (sheetRef.current?.contains(t)) return;
      if (!sheet && wrapRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); setOpen(false); btn.current?.focus(); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setHi((i) => {
          const n = all.length;
          return n ? (i + (e.key === "ArrowDown" ? 1 : -1) + n) % n : 0;
        });
      }
      if (e.key === "Home") { e.preventDefault(); setHi(0); }
      if (e.key === "End") { e.preventDefault(); setHi(Math.max(0, all.length - 1)); }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, all.length, sheet]);

  useEffect(() => {
    if (!open) return;
    const root = sheet ? sheetRef.current : wrapRef.current;
    root?.querySelector<HTMLElement>(`[data-idx="${hi}"]`)?.focus();
  }, [hi, open, sheet]);

  const list = (
    <ul role="menu" aria-label="More pages">
      {items.map((o, i) => {
        const on = itemOn(o.key);
        return (
          <li key={o.key} role="none">
            <Link
              role="menuitem"
              href={o.href}
              data-idx={i}
              data-testid={`more-${o.key}`}
              className={`select-option ${on ? "is-on" : ""} ${i === hi ? "is-hi" : ""}`}
              aria-current={on ? "page" : undefined}
              onPointerMove={() => setHi(i)}
              onClick={() => setOpen(false)}
            >
              <o.Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">{o.label}</span>
              {on && <Check className="h-4 w-4 shrink-0 text-marian" aria-hidden="true" />}
            </Link>
          </li>
        );
      })}
      {manage && (
        <>
          <li role="separator" data-testid="more-manage-divider" className="my-1.5 h-px bg-sky/40" />
          <li role="none">
            <Link
              role="menuitem"
              href={manage.href}
              data-idx={items.length}
              data-testid="more-manage"
              className={`select-option ${itemOn("manage") ? "is-on" : ""} ${hi === items.length ? "is-hi" : ""}`}
              aria-current={itemOn("manage") ? "page" : undefined}
              onPointerMove={() => setHi(items.length)}
              onClick={() => setOpen(false)}
            >
              <Wrench className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">Manage</span>
              {itemOn("manage") && <Check className="h-4 w-4 shrink-0 text-marian" aria-hidden="true" />}
            </Link>
          </li>
        </>
      )}
    </ul>
  );

  const trigger = (
    <button
      ref={btn}
      type="button"
      className={sheet
        ? `flex w-full cursor-pointer flex-col items-center gap-0.5 border-0 bg-transparent py-2 text-[11px] font-semibold no-underline transition-colors [font-family:inherit] ${active || open ? "text-marian" : "text-navy/60"}`
        : `nav-link shrink-0 text-sm ${active || open ? "nav-link-on" : ""}`}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={open ? menuId : undefined}
      aria-label="More"
      data-tip="More"
      data-testid="more-btn"
      onClick={() => {
        const i = Math.max(0, all.findIndex((o) => itemOn(o.key)));
        setHi(i);
        setOpen((o) => !o);
      }}
    >
      {sheet ? (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="6" cy="12" r="1.15" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none" />
          <circle cx="18" cy="12" r="1.15" fill="currentColor" stroke="none" />
        </svg>
      ) : (
        <span className="nav-icon" aria-hidden="true"><Ellipsis /></span>
      )}
      <span className={sheet ? undefined : "nav-label"}>More</span>
    </button>
  );

  if (sheet) {
    return (
      <div>
        {trigger}
        {open && (
          <>
            <div className="more-sheet-backdrop" data-testid="more-backdrop" onClick={() => setOpen(false)} />
            <div ref={sheetRef} id={menuId} data-testid="more-panel" className="more-sheet select-panel">
              <div className="more-sheet-handle" aria-hidden="true" />
              <p className="more-sheet-title">More</p>
              {list}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="nav-more relative">
      {trigger}
      {open && (
        <div id={menuId} data-testid="more-panel" className="select-panel absolute right-0 top-full z-50 mt-2 min-w-[15rem] py-1.5 sm:left-0 sm:right-auto">
          {list}
        </div>
      )}
    </div>
  );
}

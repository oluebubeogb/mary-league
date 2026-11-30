"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  LayoutDashboard, UserRoundCheck, ShieldAlert, Flower2, ScrollText,
  UsersRound, Sparkles, Bot, Settings, DatabaseZap, ChevronDown, Check,
} from "lucide-react";
import { OverflowNav } from "@/components/ui/OverflowNav";

const ICONS = {
  dashboard: LayoutDashboard,
  approvals: UserRoundCheck,
  moderation: ShieldAlert,
  rosary: Flower2,
  audit: ScrollText,
  users: UsersRound,
  interests: Sparkles,
  ai: Bot,
  settings: Settings,
  seed: DatabaseZap,
} as const;

export type AdminIcon = keyof typeof ICONS;
export type AdminLink = { href: string; label: string; icon: AdminIcon };

function isCurrent(path: string, href: string) {
  return href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`);
}

/**
 * Admin sub-nav: a rich dropdown on phones, a scrolling row with edge chevrons
 * on wider screens when the tabs don't all fit.
 */
export function AdminNav({ links }: { links: AdminLink[] }) {
  const path = usePathname();
  const current = links.find((l) => isCurrent(path, l.href)) ?? links[0];
  const CurrentIcon = ICONS[current.icon];
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(Math.max(0, links.findIndex((l) => l.href === current.href)));
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const routeKey = path;
  const [route, setRoute] = useState(routeKey);
  if (route !== routeKey) {
    setRoute(routeKey);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); setOpen(false); btn.current?.focus(); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setHi((i) => {
          const n = links.length;
          return n ? (i + (e.key === "ArrowDown" ? 1 : -1) + n) % n : 0;
        });
      }
      if (e.key === "Home") { e.preventDefault(); setHi(0); }
      if (e.key === "End") { e.preventDefault(); setHi(Math.max(0, links.length - 1)); }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, links.length]);

  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLElement>(`[data-idx="${hi}"]`)?.focus();
  }, [hi, open]);

  const tabs = links.map((l) => {
    const Icon = ICONS[l.icon];
    const on = isCurrent(path, l.href);
    return (
      <Link key={l.href} href={l.href} className="admin-tab" aria-current={on ? "page" : undefined}>
        <span aria-hidden="true"><Icon /></span>{l.label}
      </Link>
    );
  });

  return (
    <>
      <div ref={wrap} className="relative md:hidden">
        <button
          ref={btn}
          type="button"
          className="admin-nav-trigger"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          data-testid="admin-nav-btn"
          onClick={() => {
            setHi(Math.max(0, links.findIndex((l) => l.href === current.href)));
            setOpen((o) => !o);
          }}
        >
          <span className="page-heading-icon admin-nav-trigger-icon" aria-hidden="true"><CurrentIcon /></span>
          <span className="min-w-0 flex-1 truncate text-left font-semibold">{current.label}</span>
          <ChevronDown className={`h-5 w-5 shrink-0 text-marian transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
        {open && (
          <ul id={menuId} role="menu" aria-label="Admin sections" data-testid="admin-nav-panel" className="select-panel absolute inset-x-0 top-full z-50 mt-2 py-1.5">
            {links.map((l, i) => {
              const Icon = ICONS[l.icon];
              const on = isCurrent(path, l.href);
              return (
                <li key={l.href} role="none">
                  <Link
                    role="menuitem"
                    href={l.href}
                    data-idx={i}
                    className={`select-option ${on ? "is-on" : ""} ${i === hi ? "is-hi" : ""}`}
                    aria-current={on ? "page" : undefined}
                    onPointerMove={() => setHi(i)}
                    onClick={() => setOpen(false)}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1">{l.label}</span>
                    {on && <Check className="h-4 w-4 shrink-0 text-marian" aria-hidden="true" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="hidden md:block">
        <OverflowNav className="admin-scroll-nav rounded-2xl bg-mist p-1.5" scrollerClassName="flex gap-1">
          {tabs}
        </OverflowNav>
      </div>
    </>
  );
}

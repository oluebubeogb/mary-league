"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Bell, LogOut, Settings, ShieldCheck, UserRound, Camera, Clock, Wrench } from "lucide-react";
import { UserAvatar } from "./ui/Avatar";
import { logoutAction } from "@/app/actions/auth";
import type { HeaderViewer } from "./Header";
import { useNav } from "./nav/NavProvider";
import { sectionHref } from "@/lib/nav";

/**
 * The avatar button in the header opens this menu. It never signs anyone out by itself:
 * signing out is its own clearly labelled item.
 */
export function UserMenu({ viewer, unread }: { viewer: HeaderViewer; unread: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const path = usePathname();
  const { base, info } = useNav();
  const showManage = info.canManage && info.base === base;


  // Close the menu after navigating (adjust state during render instead of in an effect).
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) { setLastPath(path); setOpen(false); }
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); btn.current?.focus(); }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const items = [...(ref.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
        if (!items.length) return;
        e.preventDefault();
        const i = items.indexOf(document.activeElement as HTMLElement);
        items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const item = "menu-item";
  return (
    <div ref={ref} className="relative">
      <button ref={btn} type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-controls={menuId}
        aria-label={`Open your menu${unread ? `, ${unread} new notifications` : ""}`}
        className="avatar-button group relative flex items-center gap-2 rounded-full py-1 pl-1 pr-1.5 text-navy transition hover:bg-mist sm:pr-2.5">
        <UserAvatar src={viewer.avatar} name={viewer.name} size={34} className="transition-transform group-hover:scale-105" />
        <span className="hidden max-w-32 truncate text-sm font-semibold sm:inline">{viewer.name}</span>
        {unread > 0 && <span className="badge-pop absolute -left-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-[11px] font-bold text-navy ring-2 ring-white">{unread}</span>}
      </button>
      <div id={menuId} role="menu" aria-label="Your account" data-open={open} className="menu-panel absolute right-0 top-full z-50 mt-2 w-64 origin-top-right rounded-2xl border border-sky/50 bg-white p-1.5 shadow-[0_12px_40px_rgba(27,42,65,0.16)]">
        <div className="flex items-center gap-3 rounded-xl bg-mist/70 p-3">
          <UserAvatar src={viewer.avatar} name={viewer.name} size={42} />
          <div className="min-w-0">
            <p className="truncate font-semibold text-navy">{viewer.name}</p>
            <p className="truncate text-xs text-navy/60">@{viewer.username}</p>
            {viewer.status !== "verified" && <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-amber-800"><Clock className="h-3 w-3" aria-hidden="true" />Waiting for approval</p>}
          </div>
        </div>
        <div className="my-1 h-px bg-sky/40" />
        <Link role="menuitem" tabIndex={open ? 0 : -1} href="/account" className={item}><UserRound aria-hidden="true" />My profile</Link>
        <Link role="menuitem" tabIndex={open ? 0 : -1} href="/account#notifications" className={item}><Bell aria-hidden="true" />Notifications{unread > 0 && <span className="ml-auto rounded-full bg-gold/25 px-2 text-xs font-bold text-[#6b5512]">{unread}</span>}</Link>
        <Link role="menuitem" tabIndex={open ? 0 : -1} href="/account#profile" className={item}><Camera aria-hidden="true" />Profile picture</Link>
        <Link role="menuitem" tabIndex={open ? 0 : -1} href="/account#settings" className={item}><Settings aria-hidden="true" />Settings</Link>
        {showManage && <Link role="menuitem" tabIndex={open ? 0 : -1} href={sectionHref(base, "manage")} className={item} data-testid="menu-manage"><Wrench aria-hidden="true" />Manage</Link>}
        {viewer.admin && <Link role="menuitem" tabIndex={open ? 0 : -1} href="/admin" className={item}><ShieldCheck aria-hidden="true" />Admin dashboard</Link>}
        <div className="my-1 h-px bg-sky/40" />
        <form action={logoutAction}>
          <button role="menuitem" tabIndex={open ? 0 : -1} type="submit" className={`${item} w-full text-red-700 hover:bg-red-50 hover:text-red-800`}><LogOut aria-hidden="true" />Sign out</button>
        </form>
      </div>
    </div>
  );
}

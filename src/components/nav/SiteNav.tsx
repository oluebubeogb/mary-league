"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { House, Newspaper, CalendarHeart, Images, HandHeart, Sparkles, Info, Flower2, Wrench, MessagesSquare } from "lucide-react";
import { sectionHref, splitUnitPath } from "@/lib/nav";
import { useNav } from "./NavProvider";

const ITEMS = [
  [null, "Home", House], ["rosary", "Rosary", Flower2], ["news", "News", Newspaper], ["events", "Events", CalendarHeart],
  ["gallery", "Gallery", Images], ["prayers", "Prayers", HandHeart], ["about", "About", Info],
] as const;

const useIsoLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
const LONG_PRESS_MS = 450;

/**
 * The one navigation line. Every item follows the unit in view: on Owerri Archdiocese,
 * Gallery opens Owerri's gallery. Manage appears where she is an admin (here or above).
 *
 * When the full labels don't fit (narrow phones), the line turns compact: icons only, the label
 * shows as a tooltip on hover, keyboard focus or long-press, and the page in view keeps its icon
 * and label. Before hydration a CSS media query (< 640px) gives the same result.
 */
export function SiteNav() {
  const { base, info } = useNav();
  const path = usePathname();
  const split = splitUnitPath(path);
  const current = split ? split.section ?? "" : path === "/rosary" ? "rosary" : path.startsWith("/interests") ? "interests" : path.startsWith("/groups") ? "groups" : "-";
  const sameUnit = split ? split.base === base || info.path === path : path === "/rosary";
  const items: { href: string; label: string; Icon: typeof House; key: string }[] = ITEMS.map(([s, label, Icon]) => ({ href: sectionHref(base, s), label, Icon, key: s ?? "" }));
  items.push({ href: "/interests", label: "Interests", Icon: Sparkles, key: "interests" });
  items.push({ href: "/groups", label: "Groups", Icon: MessagesSquare, key: "groups" });
  if (info.canManage && (info.base === base)) items.push({ href: sectionHref(base, "manage"), label: "Manage", Icon: Wrench, key: "manage" });

  const rowRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState<boolean | null>(null);
  const measure = useCallback(() => {
    const row = rowRef.current, m = measureRef.current;
    if (!row || !m) return;
    const cs = getComputedStyle(row);
    const avail = row.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    setCompact(m.getBoundingClientRect().width > avail + 1);
  }, []);
  useIsoLayout(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (rowRef.current) ro.observe(rowRef.current);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => ro.disconnect();
  }, [measure, items.length]);

  // Touch: long-press shows the label instead of following the link.
  const [tipState, setTip] = useState<{ key: string; path: string } | null>(null);
  const tip = tipState?.path === path ? tipState.key : null;
  const timer = useRef<number | undefined>(undefined);
  const pressed = useRef<string | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const startPress = (key: string, e: React.PointerEvent) => {
    if (!compact || e.pointerType === "mouse") return;
    pressed.current = null;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      pressed.current = key; setTip({ key, path });
      window.clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(() => setTip(null), 1600);
    }, LONG_PRESS_MS);
  };
  const endPress = () => window.clearTimeout(timer.current);
  useEffect(() => () => { window.clearTimeout(timer.current); window.clearTimeout(hideTimer.current); }, []);

  return (
    <nav aria-label="Main" className="site-nav border-t border-sky/30" data-compact={compact === null ? undefined : compact ? "1" : "0"}>
      <div ref={rowRef} className="nav-row no-scrollbar container-page relative flex gap-1 overflow-x-auto py-1.5 max-sm:px-3">
        {items.map(({ href, label, Icon, key }) => {
          const on = key === current && (key === "interests" || key === "groups" || sameUnit);
          return (
            <Link key={key} href={href} aria-current={on ? "page" : undefined} data-tip={label}
              className={`nav-link shrink-0 text-sm ${on ? "nav-link-on" : ""} ${key === "manage" ? "nav-manage" : ""} ${tip === key ? "tip-on" : ""}`}
              onPointerDown={(e) => startPress(key, e)} onPointerUp={endPress} onPointerLeave={endPress} onPointerCancel={endPress}
              onContextMenu={(e) => { if (compact) e.preventDefault(); }}
              onClickCapture={(e) => { if (pressed.current === key) { e.preventDefault(); e.stopPropagation(); pressed.current = null; } }}>
              <span className="nav-icon" aria-hidden="true"><Icon /></span><span className="nav-label">{label}</span>
            </Link>
          );
        })}
        {/* Invisible copy with full labels, used only to measure whether they fit. */}
        <div className="nav-measure-clip" aria-hidden="true">
          <div ref={measureRef} className="nav-measure">
            {items.map(({ label, Icon, key }) => <span key={key} className="nav-link text-sm"><span className="nav-icon"><Icon /></span>{label}</span>)}
          </div>
        </div>
      </div>
    </nav>
  );
}

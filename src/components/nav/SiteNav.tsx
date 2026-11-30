"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Newspaper, CalendarHeart, Wrench } from "lucide-react";
import { Cross } from "@/components/icons/Cross";
import { sectionHref, splitUnitPath } from "@/lib/nav";
import { useNav } from "./NavProvider";
import { MoreMenu } from "./MoreMenu";

const ITEMS = [
  [null, "Home", House],
  ["rosary", "Rosary", Cross],
  ["news", "News", Newspaper],
  ["events", "Events", CalendarHeart],
] as const;

/**
 * Header line 2, for tablet and desktop only (hidden on phones, where the tab bar
 * is used instead). Home, Rosary, News, Events and More, following the unit in view.
 * Manage is its own item here for admins of the unit in view, and also in the avatar menu.
 */
export function SiteNav() {
  const { base, info } = useNav();
  const path = usePathname();
  const split = splitUnitPath(path);
  const current = split ? split.section ?? "" : path === "/rosary" ? "rosary" : path.startsWith("/interests") ? "interests" : "-";
  const sameUnit = split ? split.base === base || info.path === path : path === "/rosary";
  const items = ITEMS.map(([s, label, Icon]) => ({ href: sectionHref(base, s), label, Icon, key: s ?? "" }));
  const showManage = info.canManage && info.base === base;
  const manageOn = current === "manage" && sameUnit;

  return (
    <nav aria-label="Main" className="site-nav hidden border-t border-sky/30 md:block">
      <div className="nav-row no-scrollbar container-page relative flex gap-1 overflow-visible py-1.5">
        {items.map(({ href, label, Icon, key }) => {
          const on = key === current && sameUnit;
          return (
            <Link key={key} href={href} aria-current={on ? "page" : undefined} aria-label={label} data-tip={label}
              className={`nav-link shrink-0 text-sm ${on ? "nav-link-on" : ""}`}>
              <span className="nav-icon" aria-hidden="true"><Icon /></span><span className="nav-label">{label}</span>
            </Link>
          );
        })}
        <MoreMenu current={current} sameUnit={sameUnit} variant="dropdown" />
        {showManage && (
          <Link href={sectionHref(base, "manage")} aria-current={manageOn ? "page" : undefined} aria-label="Manage"
            data-tip="Manage" data-testid="nav-manage"
            className={`nav-link nav-manage shrink-0 text-sm ${manageOn ? "nav-link-on" : ""}`}>
            <span className="nav-icon" aria-hidden="true"><Wrench /></span><span className="nav-label">Manage</span>
          </Link>
        )}
      </div>
    </nav>
  );
}

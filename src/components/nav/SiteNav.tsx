"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Newspaper, CalendarHeart, Images, HandHeart, Sparkles, Info, Flower2, Wrench } from "lucide-react";
import { sectionHref, splitUnitPath } from "@/lib/nav";
import { useNav } from "./NavProvider";

const ITEMS = [
  [null, "Home", House], ["rosary", "Rosary", Flower2], ["news", "News", Newspaper], ["events", "Events", CalendarHeart],
  ["gallery", "Gallery", Images], ["prayers", "Prayers", HandHeart], ["about", "About", Info],
] as const;

/**
 * The one navigation line. Every item follows the unit in view: on Owerri Archdiocese,
 * Gallery opens Owerri's gallery. Manage appears where she is an admin (here or above).
 */
export function SiteNav() {
  const { base, info } = useNav();
  const path = usePathname();
  const split = splitUnitPath(path);
  const current = split ? split.section ?? "" : path === "/rosary" ? "rosary" : path.startsWith("/interests") ? "interests" : "-";
  const sameUnit = split ? split.base === base || info.path === path : path === "/rosary";
  const items: { href: string; label: string; Icon: typeof House; key: string }[] = ITEMS.map(([s, label, Icon]) => ({ href: sectionHref(base, s), label, Icon, key: s ?? "" }));
  items.push({ href: "/interests", label: "Interests", Icon: Sparkles, key: "interests" });
  if (info.canManage && (info.base === base)) items.push({ href: sectionHref(base, "manage"), label: "Manage", Icon: Wrench, key: "manage" });
  return (
    <nav aria-label="Main" className="site-nav border-t border-sky/30">
      <div className="no-scrollbar container-page flex gap-1 overflow-x-auto py-1.5 max-sm:px-3">
        {items.map(({ href, label, Icon, key }) => {
          const on = key === current && (key === "interests" || sameUnit);
          return (
            <Link key={key} href={href} aria-current={on ? "page" : undefined} className={`nav-link shrink-0 text-sm ${on ? "nav-link-on" : ""} ${key === "manage" ? "nav-manage" : ""}`}>
              <span className="nav-icon" aria-hidden="true"><Icon /></span>{label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

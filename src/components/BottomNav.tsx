"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, HandHeart, CalendarHeart } from "lucide-react";
import { sectionHref, splitUnitPath } from "@/lib/nav";
import { useNav } from "./nav/NavProvider";
import { Cross } from "@/components/icons/Cross";
import { MoreMenu } from "./nav/MoreMenu";

const ITEMS = [
  { section: null, label: "Home", Icon: House },
  { section: "rosary", label: "Rosary", Icon: Cross },
  { section: "prayers", label: "Prayers", Icon: HandHeart },
  { section: "events", label: "Events", Icon: CalendarHeart },
] as const;

/**
 * Phone tab bar: Home, Rosary, Prayers, Events and More. Icons only; the page in
 * view keeps its label. Follows the unit in view, like header line 2 on wider screens.
 */
export function BottomNav() {
  const path = usePathname();
  const { base, info } = useNav();
  const split = splitUnitPath(path);
  const current = split ? split.section ?? "" : path === "/rosary" ? "rosary" : path.startsWith("/interests") ? "interests" : "-";
  const sameUnit = split ? split.base === base || info.path === path : path === "/rosary";

  return (
    <nav aria-label="Quick" data-testid="tab-bar" className="tab-bar md:hidden">
      <ul className="tab-row">
        {ITEMS.map((it) => {
          const href = sectionHref(base, it.section);
          const active = (it.section ?? "") === current && sameUnit;
          return (
            <li key={it.label}>
              <Link href={href} aria-current={active ? "page" : undefined} aria-label={it.label}
                className={`tab-link ${active ? "tab-link-on" : ""}`}>
                <span className="tab-icon" aria-hidden="true"><it.Icon /></span>
                <span className="tab-label">{it.label}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <MoreMenu current={current} sameUnit={sameUnit} variant="sheet" />
        </li>
      </ul>
    </nav>
  );
}

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { sectionHref, splitUnitPath } from "@/lib/nav";
import { useNav } from "./nav/NavProvider";
import { Cross } from "@/components/icons/Cross";
import { MoreMenu } from "./nav/MoreMenu";

const ITEMS: { section: string | null; label: string; d?: string; Icon?: typeof Cross }[] = [
  { section: null, label: "Home", d: "M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" },
  { section: "rosary", label: "Rosary", Icon: Cross },
  { section: "prayers", label: "Prayers", d: "M12 21s-7-4.5-7-10a4 4 0 017-2.6A4 4 0 0119 11c0 5.5-7 10-7 10z" },
  { section: "events", label: "Events", d: "M4 6h16v14H4zM4 10h16M8 3v4m8-4v4" },
];

/**
 * Phone tab bar: Home, Rosary, Prayers, Events and More, following the unit in view.
 * Classic even grid: outline icon above an always-visible label; the page in view
 * is brand blue. Profile and account stay in the header avatar menu.
 */
export function BottomNav() {
  const path = usePathname();
  const { base, info } = useNav();
  const split = splitUnitPath(path);
  const current = split ? split.section ?? "" : path === "/rosary" ? "rosary" : path.startsWith("/interests") ? "interests" : "-";
  const sameUnit = split ? split.base === base || info.path === path : path === "/rosary";

  return (
    <nav aria-label="Quick" data-testid="tab-bar" className="fixed inset-x-0 bottom-0 z-40 border-t border-sky/50 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="grid grid-cols-5">
        {ITEMS.map((it) => {
          const href = sectionHref(base, it.section);
          const active = (it.section ?? "") === current && sameUnit;
          return (
            <li key={it.label}>
              <Link href={href} aria-current={active ? "page" : undefined} aria-label={it.label}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold no-underline transition-colors ${active ? "text-marian" : "text-navy/60"}`}>
                {it.Icon ? <it.Icon size={22} /> : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={it.d} /></svg>}
                {it.label}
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

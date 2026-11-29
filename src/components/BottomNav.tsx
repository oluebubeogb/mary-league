"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { sectionHref, splitUnitPath } from "@/lib/nav";
import { useNav } from "./nav/NavProvider";
import { Crucifix } from "@/components/icons/Crucifix";

const ITEMS: { section: string | null; label: string; d?: string; Icon?: typeof Crucifix }[] = [
  { section: null, label: "Home", d: "M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" },
  { section: "rosary", label: "Rosary", Icon: Crucifix },
  { section: "prayers", label: "Prayers", d: "M12 21s-7-4.5-7-10a4 4 0 017-2.6A4 4 0 0119 11c0 5.5-7 10-7 10z" },
  { section: "events", label: "Events", d: "M4 6h16v14H4zM4 10h16M8 3v4m8-4v4" },
  { section: "me", label: "Me", d: "M12 12a4 4 0 100-8 4 4 0 000 8zm-8 9a8 8 0 0116 0" },
];

/** Phone tab bar; like the header nav it follows the unit in view. */
export function BottomNav({ signedIn }: { signedIn: boolean }) {
  const path = usePathname();
  const { base } = useNav();
  const split = splitUnitPath(path);
  const cur = split ? split.section ?? "" : path === "/rosary" ? "rosary" : path.startsWith("/account") ? "me" : "-";
  return (
    <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-40 border-t border-sky/50 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="grid grid-cols-5">
        {ITEMS.map((it) => {
          const href = it.section === "me" ? (signedIn ? "/account" : "/login") : sectionHref(base, it.section);
          const active = (it.section ?? "") === cur;
          return (
            <li key={it.label}>
              <Link href={href} aria-current={active ? "page" : undefined} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold no-underline transition-colors ${active ? "text-marian" : "text-navy/60"}`}>
                {it.Icon ? <it.Icon size={22} /> : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={it.d} /></svg>}
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

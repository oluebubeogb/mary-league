"use client";
import { useRef } from "react";

/** Quick filter for long lists (e.g. 59 dioceses, many parishes). Works without JS: list is still shown. */
export function ChildFilter({ children, count }: { children: React.ReactNode; count: number }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref}>
      {count > 8 && (
        <input type="search" aria-label="Filter list" placeholder={`Search ${count}…`} className="input mt-3 max-w-sm"
          onChange={(e) => {
            const q = e.target.value.toLowerCase().trim();
            ref.current?.querySelectorAll<HTMLElement>("[data-name]").forEach((li) => { li.hidden = !!q && !li.dataset.name!.includes(q); });
          }} />
      )}
      {children}
    </div>
  );
}

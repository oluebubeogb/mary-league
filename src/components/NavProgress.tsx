"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * A slim blue bar across the top while a page is loading after a link click.
 * (Used instead of loading.tsx so server redirects stay real HTTP redirects.)
 */
export function NavProgress() {
  const path = usePathname();
  const key = path;
  const [active, setActive] = useState(false);
  const [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) { setLastKey(key); setActive(false); }

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname) return;
      setActive(true);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  // Never get stuck if a navigation ends up on the same URL.
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => setActive(false), 8000);
    return () => clearTimeout(t);
  }, [active]);

  return <div aria-hidden="true" className={`nav-progress ${active ? "nav-progress-on" : ""}`} />;
}

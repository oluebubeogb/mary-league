"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { parseScope, splitUnitPath, SCOPE_COOKIE, UNIT_COOKIE, type NavInfo, type Scope } from "@/lib/nav";

interface NavState {
  info: NavInfo; base: string; loading: boolean; scope: Scope;
  setScope: (s: Scope) => void;
  rememberUnit: (url: string, name: string) => void;
}
const Ctx = createContext<NavState | null>(null);
export const useNav = () => { const c = useContext(Ctx); if (!c) throw new Error("NavProvider missing"); return c; };

const YEAR = 60 * 60 * 24 * 365;
function setCookie(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${YEAR}; samesite=lax`;
}
function readCookie(name: string) {
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

/**
 * Keeps the header in step with the page: which unit the nav links point at (so Gallery on
 * Owerri's page shows Owerri's gallery), whether Manage shows, and the "levels below" scope.
 */
export function NavProvider({ initial, initialScope, children }: { initial: NavInfo; initialScope: Scope; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [info, setInfo] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [scope, setScopeState] = useState<Scope>(initialScope);
  const cache = useRef(new Map<string, NavInfo>());
  const [version, setVersion] = useState(0);

  // Fetch the unit context whenever the path changes (unit pages are cached; others depend on the remembered unit).
  useEffect(() => {
    const split = splitUnitPath(pathname);
    const key = `${pathname}|${split ? "" : readCookie(UNIT_COOKIE) ?? ""}`;
    const hit = cache.current.get(key);
    if (hit) { setInfo(hit); return; }
    if (info.path === pathname && version === 0) { cache.current.set(key, info); return; }
    let gone = false;
    setLoading(true);
    fetch(`/api/nav?path=${encodeURIComponent(pathname)}`).then((r) => r.json()).then((n: NavInfo) => {
      cache.current.set(key, n);
      if (!gone) setInfo(n);
    }).catch(() => {}).finally(() => { if (!gone) setLoading(false); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only refetch on navigation or a new remembered unit
  }, [pathname, version]);

  // Remember the unit she is looking at, so Rosary/Interests and her next visit open there.
  useEffect(() => {
    if (!info.isUnitRoute || info.path !== pathname) return;
    if (readCookie(UNIT_COOKIE) !== info.base) setCookie(UNIT_COOKIE, info.base);
    try { localStorage.setItem("mlg-unit", JSON.stringify({ url: info.base, name: info.unit.name, id: info.unit.id })); } catch {}
  }, [info, pathname]);

  // A ?scope= in the address wins (shared links); otherwise the remembered choice.
  useEffect(() => {
    const fromUrl = parseScope(new URLSearchParams(window.location.search).get("scope"));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the address bar after navigation
    if (fromUrl) { setScopeState(fromUrl); if (readCookie(SCOPE_COOKIE) !== fromUrl) setCookie(SCOPE_COOKIE, fromUrl); }
  }, [pathname]);

  const setScope = useCallback((s: Scope) => {
    setScopeState(s);
    setCookie(SCOPE_COOKIE, s);
    try { localStorage.setItem("mlg-scope", s); } catch {}
    const u = new URL(window.location.href);
    if (s === "this") u.searchParams.set("scope", "this"); else u.searchParams.delete("scope");
    router.replace(u.pathname + u.search, { scroll: false });
    router.refresh();
  }, [router]);

  const rememberUnit = useCallback((url: string, name: string) => {
    setCookie(UNIT_COOKIE, url);
    try { localStorage.setItem("mlg-unit", JSON.stringify({ url, name })); } catch {}
    setVersion((v) => v + 1); // pages without a unit in the address read the new choice
  }, []);

  const split = splitUnitPath(pathname);
  const base = split && info.path !== pathname ? split.base : info.base;
  return <Ctx.Provider value={{ info, base, loading, scope, setScope, rememberUnit }}>{children}</Ctx.Provider>;
}

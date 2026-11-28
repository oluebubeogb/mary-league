import { cookies } from "next/headers";
import { resolvePath, getRoot, getChain, urlFromChain } from "@/lib/units";
import { canManageUnit } from "@/lib/permissions";
import { getViewer } from "@/lib/auth";
import { parseScope, splitUnitPath, SCOPE_COOKIE, UNIT_COOKIE, type NavInfo, type Scope } from "@/lib/nav";
import type { Unit } from "@/db/schema";

/** "Include levels below" unless the URL (?scope=this) or the remembered choice says otherwise. */
export async function getScope(sp?: Record<string, string | string[] | undefined>): Promise<Scope> {
  const raw = sp?.scope; const fromUrl = parseScope(Array.isArray(raw) ? raw[0] : raw);
  if (fromUrl) return fromUrl;
  const jar = await cookies();
  return parseScope(jar.get(SCOPE_COOKIE)?.value) ?? "below";
}

export async function includeBelow(sp?: Record<string, string | string[] | undefined>) {
  return (await getScope(sp)) === "below";
}

/** The unit remembered from the header filter (or the last unit page visited); national if none. */
export async function rememberedUnit(): Promise<Unit> {
  const jar = await cookies();
  const raw = jar.get(UNIT_COOKIE)?.value;
  if (raw && raw.startsWith("/") && raw.length < 300) {
    const r = await resolvePath(raw.split("/").filter(Boolean)).catch(() => null);
    if (r) return r.unit;
  }
  return getRoot();
}

function toNavUnit(u: Unit, url: string) {
  return { id: u.id, name: u.name, shortName: u.shortName, level: u.level, avatarImage: u.avatarImage, url, parentId: u.parentId };
}

/** Header context for a path: which unit the nav points at and whether "Manage" shows. */
export async function navInfoFor(path: string): Promise<NavInfo> {
  const split = splitUnitPath(path);
  let unit: Unit | null = null;
  if (split) {
    const r = await resolvePath(split.base.split("/").filter(Boolean)).catch(() => null);
    unit = r?.unit ?? null;
  }
  if (!unit) unit = await rememberedUnit();
  const chain = await getChain(unit);
  const url = urlFromChain(chain);
  const viewer = await getViewer();
  return {
    path, base: url, unit: toNavUnit(unit, url), canManage: canManageUnit(viewer, unit), isUnitRoute: !!split,
    trail: chain.map((u, i) => ({ name: u.level === "national" ? "Nigeria" : u.shortName ?? u.name, url: urlFromChain(chain.slice(0, i + 1)), level: u.level })),
  };
}

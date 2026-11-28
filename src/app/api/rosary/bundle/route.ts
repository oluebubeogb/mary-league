import { buildBundle, isKnownLanguage } from "@/lib/rosary-server";
import { getUnit } from "@/lib/units";

/** Everything the player needs for one language (and unit): latest texts + approved audio. Cached by the service worker. */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const lang = sp.get("lang") ?? "en";
  if (!(await isKnownLanguage(lang))) return Response.json({ error: "Unknown language" }, { status: 400 });
  const unitId = sp.get("unit") ?? "";
  const unit = /^[0-9a-f-]{36}$/.test(unitId) ? await getUnit(unitId) : null;
  return Response.json(await buildBundle(lang, unit), { headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=86400" } });
}

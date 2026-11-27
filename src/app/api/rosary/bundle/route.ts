import { LANGUAGES, type Lang } from "@/lib/rosary";
import { buildBundle } from "@/lib/rosary-server";

/** Everything the player needs for one language: latest texts + approved audio. Cached by the service worker. */
export async function GET(req: Request) {
  const lang = (new URL(req.url).searchParams.get("lang") ?? "en") as Lang;
  if (!LANGUAGES.some((l) => l.code === lang)) return Response.json({ error: "Unknown language" }, { status: 400 });
  return Response.json(await buildBundle(lang), { headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=86400" } });
}


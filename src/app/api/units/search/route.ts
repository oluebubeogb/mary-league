import { searchAll } from "@/lib/unit-browse";
import { rateLimit } from "@/lib/ratelimit";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!(await rateLimit(`unit-search:${ip}`, 240, 60))) return Response.json([], { status: 429 });
  return Response.json(await searchAll(q), { headers: { "Cache-Control": "public, max-age=30" } });
}

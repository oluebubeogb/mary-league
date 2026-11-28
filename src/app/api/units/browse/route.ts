import { browse } from "@/lib/unit-browse";

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("parent") ?? "";
  const r = await browse(/^[0-9a-f-]{36}$/.test(id) ? id : null);
  if (!r) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(r, { headers: { "Cache-Control": "public, max-age=60" } });
}

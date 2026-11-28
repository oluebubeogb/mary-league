import { navInfoFor } from "@/lib/unit-context";

/** Unit context for the header nav after a client-side navigation. */
export async function GET(req: Request) {
  const path = new URL(req.url).searchParams.get("path") ?? "/";
  if (!path.startsWith("/") || path.length > 400) return Response.json({ error: "Bad path" }, { status: 400 });
  return Response.json(await navInfoFor(path), { headers: { "Cache-Control": "private, no-store" } });
}

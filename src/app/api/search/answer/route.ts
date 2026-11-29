import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";
import { answer } from "@/lib/search-ai";

export async function POST(req: Request) {
  const v = await getViewer();
  if (!v) return NextResponse.json({ ok: false, error: "Sign in to use AI answers." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { q?: string };
  const q = String(body.q ?? "").trim().slice(0, 120);
  if (q.length < 3) return NextResponse.json({ ok: false, error: "Type a longer question." }, { status: 400 });
  if (!(await rateLimit(`search-ai:${v.id}`, 10, 300))) return NextResponse.json({ ok: false, error: "Too many AI answers. Try again in a few minutes." }, { status: 429 });
  return NextResponse.json(await answer(v, q));
}

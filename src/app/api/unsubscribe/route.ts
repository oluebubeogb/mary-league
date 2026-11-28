import { NextRequest, NextResponse } from "next/server";
import { applyUnsubscribe, readUnsubscribeToken } from "@/lib/mail";

/** RFC 8058 one-click unsubscribe (List-Unsubscribe-Post). Mail apps POST here without cookies. */
export async function POST(req: NextRequest) {
  const v = readUnsubscribeToken(req.nextUrl.searchParams.get("t"));
  if (!v) return new NextResponse("Invalid link", { status: 400 });
  await applyUnsubscribe(v);
  return new NextResponse("Unsubscribed", { status: 200 });
}

/** A plain click on the header link: show the page (GET never changes anything). */
export async function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get("t") ?? "";
  return NextResponse.redirect(new URL(`/unsubscribe?t=${encodeURIComponent(t)}`, req.nextUrl.origin));
}

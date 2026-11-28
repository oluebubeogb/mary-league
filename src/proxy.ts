import { NextResponse, type NextRequest } from "next/server";

/** Pass the requested path to the root layout so the header can render the right unit context on the server. */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-mlg-path", request.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!api/|_next/|media/|images/|icons/|brand/|sw\\.js|manifest\\.webmanifest|favicon\\.ico|icon\\.png|apple-icon\\.png|.*\\.(?:png|jpg|jpeg|webp|svg|ico|js|css|txt|xml)$).*)"],
};

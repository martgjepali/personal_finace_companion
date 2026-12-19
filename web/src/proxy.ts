import { NextResponse, type NextRequest } from "next/server";

// A quick first check only: no session cookie means go and sign in. The real check
// (is the session valid?) happens on the server in every API route.
const SESSION_COOKIE = "pfc_session";
const PUBLIC = ["/login", "/register"];

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PUBLIC.includes(pathname)) return NextResponse.next();
  if (req.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Pages only: not the API (it answers 401 itself), Next's own files, or static assets.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|sw\\.js|offline\\.html|.*\\.(?:png|jpg|jpeg|svg|webp|ico|txt|xml|webmanifest)$).*)"],
};

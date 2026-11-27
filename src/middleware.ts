import { NextResponse, type NextRequest } from "next/server";
export function middleware(req: NextRequest) {
  const authed = req.cookies.has("cf_session");
  const { pathname } = req.nextUrl;
  if (!authed && pathname !== "/login") return NextResponse.redirect(new URL("/login", req.url));
  if (authed && pathname === "/login") return NextResponse.redirect(new URL("/my-work", req.url));
  return NextResponse.next();
}
export const config = { matcher: ["/((?!api|_next|favicon.ico).*)"] };

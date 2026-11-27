import { NextResponse, type NextRequest } from "next/server";
// No login screen: old /login links go straight into the app.
export function middleware(req: NextRequest) {
  return NextResponse.redirect(new URL("/my-work", req.url));
}
export const config = { matcher: ["/login"] };

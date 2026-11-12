import { NextResponse } from "next/server";
import {
  GOOGLE_COOKIE,
  googleReady,
  siteBase,
  startGoogle,
} from "@/lib/google";

// Starts Google sign-in. ?next=/some/page is remembered so people land back where they were.
export async function GET(request: Request) {
  const here = new URL(request.url);
  const base = siteBase(here.origin);
  // Always start on the main address, so the cookies match the address Google returns to.
  if (base !== here.origin && !here.hostname.endsWith("localhost"))
    return NextResponse.redirect(`${base}${here.pathname}${here.search}`);
  const next = here.searchParams.get("next") ?? "";
  if (!googleReady())
    return NextResponse.redirect(`${base}/login?error=not_configured`);
  const { url, cookie } = startGoogle(here.origin);
  const response = NextResponse.redirect(url);
  response.cookies.set(GOOGLE_COOKIE, cookie, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: 600,
  });
  if (next.startsWith("/") && !next.startsWith("//") && next.length < 300)
    response.cookies.set("dx_next", next, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/api/auth/google",
      maxAge: 600,
    });
  return response;
}
export const dynamic = "force-dynamic";

import { NextResponse } from 'next/server'
import { GOOGLE_COOKIE, googleReady, siteBase, startGoogle } from '@/lib/google'
import { APP_COOKIE, validChallenge } from '@/lib/app-handoff'

// Starts "Continue with Google" (switched back on by the owner, 24 Dec 2026). The account is found by its email
// address, so someone who signed up with a password lands in that same account, and the other way round.
export async function GET(request: Request) {
  const here = new URL(request.url)
  const base = siteBase(here.origin)
  // Always start on the main address, so the cookies match the address Google returns to.
  if (base !== here.origin && !here.hostname.endsWith('localhost')) return NextResponse.redirect(`${base}${here.pathname}${here.search}`)
  const next = here.searchParams.get('next') ?? ''
  if (!googleReady()) return NextResponse.redirect(`${base}/login?error=not_configured`)
  const { url, cookie } = startGoogle(here.origin)
  // Google posts the answer back from its own site, and browsers only send SameSite=None cookies with such a post.
  const kind = { httpOnly: true, secure: true, sameSite: cookie.startsWith('idtoken') ? 'none' as const : 'lax' as const, path: '/api/auth/google', maxAge: 600 }
  const response = NextResponse.redirect(url)
  response.cookies.set(GOOGLE_COOKIE, cookie, kind)
  if (next.startsWith('/') && !next.startsWith('//') && next.length < 300) response.cookies.set('dx_next', next, kind)
  // Started from the BAPPI Android app (opened in the phone's browser tab): remember its challenge.
  const app = here.searchParams.get('app')
  if (validChallenge(app)) response.cookies.set(APP_COOKIE, app, kind)
  return response
}
export const dynamic = 'force-dynamic'

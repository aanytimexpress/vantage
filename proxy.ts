import { NextResponse, type NextRequest } from 'next/server'

// Anyone can look around and use the browser tools (Google's AdSense crawler must see them too).
// The AI metadata tool asks for sign-in only when you generate (its API checks the session).
// Your own hours, your profile and the admin panel need a signed-in account. Pages send people to /login
// (and back afterwards); APIs answer 401.
const OPEN_EXACT = ['/', '/tools', '/api/tools', '/api/site', '/api/presence', '/api/visits', '/api/events', '/software-library', '/api/software', '/about', '/portfolio', '/batch', '/notifications', '/privacy', '/terms', '/contact', '/api/contact', '/guides', '/opengraph-image', '/robots.txt', '/sitemap.xml']
// The Software Library can be browsed without an account. /api/downloads checks sign-in itself,
// so a signed-out visitor is sent to the login page (and back) instead of getting a JSON error.
// Guests can look at team hours (the page and its saved data). Scanning Discord (POST) still needs an account.
const OPEN_GET = ['/work-hours', '/api/discord/team', '/api/batch', '/api/notifications']
// The data backup checks for the super admin or the backup key itself (see app/api/admin/backup).
const OPEN_SELF_CHECKED = ['/api/admin/backup']
// ReelFly (Chrome extension) premium: payment callbacks from BDGate and the extension's license checks.
const OPEN_PREFIX = ['/login', '/tools/', '/guides/', '/api/auth/', '/api/cron/', '/software-library/', '/api/software/', '/api/downloads/', '/api/reelfly/', '/reelfly/premium', '/reelfly/privacy']

const b64urlToBytes = (value: string) => {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  return Uint8Array.from(atob(base64), c => c.charCodeAt(0))
}

// Same check as lib/session.ts (HMAC-SHA256 over the payload, not expired), using Web Crypto.
async function validSession(raw: string | undefined) {
  const secret = process.env.AUTH_SECRET
  if (!raw || !secret) return false
  const [payload, signature] = raw.split('.')
  if (!payload || !signature) return false
  try {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
    const ok = await crypto.subtle.verify('HMAC', key, b64urlToBytes(signature), new TextEncoder().encode(payload))
    if (!ok) return false
    const { uid, exp } = JSON.parse(new TextDecoder().decode(b64urlToBytes(payload))) as { uid?: number; exp?: number }
    return Boolean(uid) && typeof exp === 'number' && exp > Date.now()
  } catch { return false }
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  if ((request.method === 'GET' || request.method === 'HEAD') && OPEN_GET.includes(pathname)) return NextResponse.next()
  if (OPEN_SELF_CHECKED.includes(pathname)) return NextResponse.next()
  if (OPEN_EXACT.includes(pathname) || OPEN_PREFIX.some(p => pathname === p || pathname.startsWith(p.endsWith('/') ? p : `${p}/`))) return NextResponse.next()
  if (await validSession(request.cookies.get('dx_session')?.value)) return NextResponse.next()
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const login = new URL('/login', request.url)
  if (pathname !== '/') login.searchParams.set('next', `${pathname}${search}`)
  return NextResponse.redirect(login)
}

// Skip Next.js internals and files with an extension (logo, icons, images).
export const config = { matcher: ['/((?!_next/|.*\\.[a-zA-Z0-9]+$).*)'] }

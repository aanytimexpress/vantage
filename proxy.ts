import { NextResponse, type NextRequest } from 'next/server'

// Anyone can look around and use the browser tools (Google's AdSense crawler must see them too).
// The AI metadata tool asks for sign-in only when you generate (its API checks the session).
// Your own hours, your profile and the admin panel need a signed-in account. Pages send people to /login
// (and back afterwards); APIs answer 401.
const OPEN_EXACT = ['/', '/tools', '/api/tools', '/api/site', '/api/presence', '/api/visits', '/api/events', '/api/stats', '/scripts', '/extensions', '/software-library', '/api/software', '/about', '/about-me', '/batch', '/metadata', '/notifications', '/privacy', '/terms', '/contact', '/api/contact', '/guides', '/opengraph-image', '/robots.txt', '/sitemap.xml', '/file-review', '/api/file-review/settings', '/api/messages/unsubscribe', '/api/messages/unread', '/api/messages/config', '/api/push']
// The Software Library can be browsed without an account. /api/downloads checks sign-in itself,
// so a signed-out visitor is sent to the login page (and back) instead of getting a JSON error.
// Team hours (the page and its saved data) are for signed-in team members only.
const OPEN_GET = ['/api/batch', '/api/notifications']
// The data backup checks for the super admin or the backup key itself (see app/api/admin/backup).
const OPEN_SELF_CHECKED = ['/api/admin/backup']
// ReelFly (Chrome extension) premium: payment callbacks from BDGate and the extension's license checks.
const OPEN_PREFIX = ['/login', '/tools/', '/guides/', '/og/', '/api/auth/', '/api/cron/', '/software-library/', '/api/software/', '/api/downloads/', '/api/reelfly/', '/reelfly/premium', '/reelfly/privacy']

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

// Template Studio (cm-factory, its own Vercel project) is served at a hidden path of this site by a plain rewrite in
// next.config.mjs, straight from the visitor's nearest edge to the studio (no hop through this proxy's US server,
// which made every studio click slow). The studio checks the gate itself: it only lets in a request that carries
// the studio_pass cookie that app/api/admin/studio sets for the super admin after the PIN (lib/studio.ts).
// Every page says which address is the real one (rel="canonical", as an HTTP header, which Google reads like the
// <link> tag): always https://bappi.online plus the path, without query strings. The same pages are also reachable
// on the project's *.vercel.app addresses and with ?next=… or tracking parameters, and without this Google files
// them as "Duplicate without user-selected canonical".
const SITE = 'https://bappi.online'
const next = (request: NextRequest) => {
  const res = NextResponse.next()
  const { pathname } = request.nextUrl
  if ((request.method === 'GET' || request.method === 'HEAD') && !pathname.startsWith('/api/') && pathname !== '/opengraph-image' && !pathname.startsWith('/og/')) {
    res.headers.set('Link', `<${SITE}${pathname === '/' ? '/' : pathname.replace(/\/+$/, '')}>; rel="canonical"`)
  }
  return res
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  if ((request.method === 'GET' || request.method === 'HEAD') && OPEN_GET.includes(pathname)) return next(request)
  if (OPEN_SELF_CHECKED.includes(pathname)) return next(request)
  if (OPEN_EXACT.includes(pathname) || OPEN_PREFIX.some(p => pathname === p || pathname.startsWith(p.endsWith('/') ? p : `${p}/`))) return next(request)
  if (await validSession(request.cookies.get('dx_session')?.value)) return next(request)
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const login = new URL('/login', request.url)
  if (pathname !== '/') login.searchParams.set('next', `${pathname}${search}`)
  return NextResponse.redirect(login)
}

// Skip Next.js internals and files with an extension (logo, icons, images).
// The studio's hidden path is left out too: next.config.mjs rewrites it to the studio, which checks its own gate.
export const config = { matcher: ['/((?!_next/|studio-124a1a2af74e(?:/|$)|.*\\.[a-zA-Z0-9]+$).*)'] }

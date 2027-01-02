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

const sessionCookie = (request: NextRequest) => request.cookies.get('dx_s')?.value || request.cookies.get('dx_session')?.value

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

// ALPHA 12 on its own address (NEXT_PUBLIC_CHAT_ORIGIN, e.g. https://chat.bappi.online): that address serves only the
// chat frame and the APIs, and the chat frame gets a strict script policy with a fresh nonce on every load, so only this
// site's own scripts can run next to the chat keys. bappi.online itself shows the chat in a frame from there.
const CHAT_ORIGIN = (process.env.NEXT_PUBLIC_CHAT_ORIGIN || '').replace(/\/+$/, '')
const CHAT_HOST = CHAT_ORIGIN ? new URL(CHAT_ORIGIN).host : ''
const FRAMERS = "'self' https://bappi.online https://www.bappi.online"
const chatPolicy = (nonce: string) => [
  "default-src 'self'",
  `script-src 'self' 'nonce-${nonce}'`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "connect-src 'self' wss://*.supabase.co https://vercel.com https://*.blob.vercel-storage.com https://*.r2.cloudflarestorage.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "frame-src 'none'",
  `frame-ancestors ${FRAMERS}`,
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')
function chatPage(request: NextRequest) {
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64')
  const policy = chatPolicy(nonce)
  const headers = new Headers(request.headers)
  headers.set('content-security-policy', policy) // Next.js reads the nonce from here and puts it on its own scripts
  const res = NextResponse.next({ request: { headers } })
  res.headers.set('Content-Security-Policy', policy)
  res.headers.set('Cache-Control', 'private, no-store')
  return res
}
// Moves an older bappi.online-only session cookie to the shared one (dx_s) that the chat address can read too.
function shareSession(request: NextRequest, res: NextResponse) {
  const old = request.cookies.get('dx_session')?.value
  if (!CHAT_HOST || !old || request.cookies.get('dx_s')) return res
  const host = (request.headers.get('host') ?? '').split(':')[0].toLowerCase()
  if (host !== 'bappi.online' && !host.endsWith('.bappi.online')) return res
  try {
    const { exp } = JSON.parse(new TextDecoder().decode(b64urlToBytes(old.split('.')[0]))) as { exp?: number }
    const maxAge = Math.floor(((exp ?? 0) - Date.now()) / 1000)
    if (maxAge > 0) res.cookies.set('dx_s', old, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge, domain: 'bappi.online' })
    res.cookies.delete('dx_session')
  } catch { /* a broken cookie is left for the sign-in to replace */ }
  return res
}

export async function proxy(request: NextRequest) {
  return shareSession(request, await route(request))
}

async function route(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  if (CHAT_HOST) {
    const host = (request.headers.get('host') ?? '').toLowerCase()
    if (host === CHAT_HOST) {
      if (pathname === '/messages/embed') {
        if (await validSession(sessionCookie(request))) return chatPage(request)
        return NextResponse.redirect(`https://bappi.online/login?next=${encodeURIComponent('/messages')}`)
      }
      // everything else on the chat address belongs to the main site (the APIs are the same on both)
      if (!pathname.startsWith('/api/')) return NextResponse.redirect(`https://bappi.online${pathname}${search}`)
    } else if (pathname === '/messages/embed') {
      return NextResponse.redirect(`${CHAT_ORIGIN}/messages/embed${search}`)
    }
  }
  if ((request.method === 'GET' || request.method === 'HEAD') && OPEN_GET.includes(pathname)) return next(request)
  if (OPEN_SELF_CHECKED.includes(pathname)) return next(request)
  if (OPEN_EXACT.includes(pathname) || OPEN_PREFIX.some(p => pathname === p || pathname.startsWith(p.endsWith('/') ? p : `${p}/`))) return next(request)
  if (await validSession(sessionCookie(request))) return next(request)
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const login = new URL('/login', request.url)
  if (pathname !== '/') login.searchParams.set('next', `${pathname}${search}`)
  return NextResponse.redirect(login)
}

// Skip Next.js internals and files with an extension (logo, icons, images).
// The studio's hidden path is left out too: next.config.mjs rewrites it to the studio, which checks its own gate.
export const config = { matcher: ['/((?!_next/|studio-124a1a2af74e(?:/|$)|.*\\.[a-zA-Z0-9]+$).*)'] }

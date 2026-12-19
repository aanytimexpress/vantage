import { NextResponse, type NextRequest } from 'next/server'

// Anyone can look around and use the browser tools (Google's AdSense crawler must see them too).
// The AI metadata tool asks for sign-in only when you generate (its API checks the session).
// Your own hours, your profile and the admin panel need a signed-in account. Pages send people to /login
// (and back afterwards); APIs answer 401.
const OPEN_EXACT = ['/', '/tools', '/api/tools', '/api/site', '/api/presence', '/api/visits', '/api/events', '/api/stats', '/software-library', '/api/software', '/about', '/portfolio', '/batch', '/notifications', '/privacy', '/terms', '/contact', '/api/contact', '/guides', '/opengraph-image', '/robots.txt', '/sitemap.xml']
// The Software Library can be browsed without an account. /api/downloads checks sign-in itself,
// so a signed-out visitor is sent to the login page (and back) instead of getting a JSON error.
// Team hours (the page and its saved data) are for signed-in team members only.
const OPEN_GET = ['/api/batch', '/api/notifications']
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

// Template Studio (cm-factory, its own Vercel project) is served at a hidden path of this site, only to the super
// admin who unlocked it with the Studio PIN (app/admin/studio): the request needs the site session AND a studio
// pass for the same account, signed after the server checked the super admin role. Everyone else lands on the
// PIN page (which itself is super admin only).
const STUDIO_BASE = process.env.STUDIO_BASE || '/studio-124a1a2af74e'
const STUDIO_ORIGIN = process.env.STUDIO_ORIGIN || 'https://cm-factory-shahadat-hossains-projects-7d622de1.vercel.app'

async function hmacOk(data: string, signature: string) {
  const secret = process.env.AUTH_SECRET
  if (!secret) return false
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  return crypto.subtle.verify('HMAC', key, b64urlToBytes(signature), new TextEncoder().encode(data))
}
const uidOf = (raw: string) => JSON.parse(new TextDecoder().decode(b64urlToBytes(raw.split('.')[0]))) as { uid?: number; exp?: number; scope?: string }

// Single sign-on: the studio trusts this fresh signed header instead of asking for its own password.
async function studioSso() {
  const secret = process.env.STUDIO_SSO_SECRET
  if (!secret) return null
  const ts = String(Date.now())
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`sso:${ts}`)))
  return `${ts}.${btoa(String.fromCharCode(...sig)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
}

async function studioAllowed(request: NextRequest) {
  const session = request.cookies.get('dx_session')?.value
  const pass = request.cookies.get('studio_pass')?.value
  if (!session || !pass || !(await validSession(session))) return false
  const [payload, signature] = pass.split('.')
  if (!payload || !signature) return false
  try {
    if (!(await hmacOk(`studio:${payload}`, signature))) return false
    const p = uidOf(pass)
    return p.scope === 'studio' && typeof p.exp === 'number' && p.exp > Date.now() && p.uid === uidOf(session).uid
  } catch { return false }
}

// Every page says which address is the real one (rel="canonical", as an HTTP header, which Google reads like the
// <link> tag): always https://bappi.online plus the path, without query strings. The same pages are also reachable
// on the project's *.vercel.app addresses and with ?next=… or tracking parameters, and without this Google files
// them as "Duplicate without user-selected canonical".
const SITE = 'https://bappi.online'
const next = (request: NextRequest) => {
  const res = NextResponse.next()
  const { pathname } = request.nextUrl
  if ((request.method === 'GET' || request.method === 'HEAD') && !pathname.startsWith('/api/') && pathname !== '/opengraph-image') {
    res.headers.set('Link', `<${SITE}${pathname === '/' ? '/' : pathname.replace(/\/+$/, '')}>; rel="canonical"`)
  }
  return res
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  if (pathname === STUDIO_BASE || pathname.startsWith(`${STUDIO_BASE}/`)) {
    if (await studioAllowed(request)) {
      const headers = new Headers(request.headers)
      headers.delete('x-studio-sso')
      const sso = await studioSso()
      if (sso) headers.set('x-studio-sso', sso)
      return NextResponse.rewrite(new URL(`${pathname}${search}`, STUDIO_ORIGIN), { request: { headers } })
    }
    if (pathname.startsWith(`${STUDIO_BASE}/api/`)) return NextResponse.json({ error: 'Studio is locked.' }, { status: 401 })
    return NextResponse.redirect(new URL('/admin/studio', request.url))
  }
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
export const config = { matcher: ['/((?!_next/|.*\\.[a-zA-Z0-9]+$).*)', '/studio-124a1a2af74e', '/studio-124a1a2af74e/:path*'] }

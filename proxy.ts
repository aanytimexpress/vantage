import { neon } from '@neondatabase/serverless'
import { NextResponse, type NextRequest } from 'next/server'

// Anyone can look around (home page and the tools list). Using any tool, team hours,
// your profile or the admin panel needs a signed-in account. Pages send people to /login
// (and back afterwards); APIs answer 401.
const OPEN_EXACT = ['/', '/tools', '/api/tools', '/api/site', '/api/presence', '/api/visits', '/software-library', '/api/software', '/about', '/portfolio', '/batch', '/privacy', '/terms', '/opengraph-image', '/robots.txt', '/sitemap.xml']
// The Software Library can be browsed without an account. /api/downloads checks sign-in itself,
// so a signed-out visitor is sent to the login page (and back) instead of getting a JSON error.
// Guests can look at team hours (the page and its saved data). Scanning Discord (POST) still needs an account.
const OPEN_GET = ['/work-hours', '/api/discord/team', '/api/batch']
// The data backup checks for the super admin or the backup key itself (see app/api/admin/backup).
const OPEN_SELF_CHECKED = ['/api/admin/backup']
// ReelFly (Chrome extension) premium: payment callbacks from BDGate and the extension's license checks.
const OPEN_PREFIX = ['/login', '/api/auth/', '/api/cron/', '/software-library/', '/api/software/', '/api/downloads/', '/api/reelfly/', '/reelfly/premium', '/reelfly/privacy']

const b64urlToBytes = (value: string) => {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  return Uint8Array.from(atob(base64), c => c.charCodeAt(0))
}

// Same check as lib/session.ts (HMAC-SHA256 over the payload, not expired), using Web Crypto.
// Gives the account id, or 0 when there is no valid session.
async function sessionUid(raw: string | undefined) {
  const secret = process.env.AUTH_SECRET
  if (!raw || !secret) return 0
  const [payload, signature] = raw.split('.')
  if (!payload || !signature) return false
  try {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
    const ok = await crypto.subtle.verify('HMAC', key, b64urlToBytes(signature), new TextEncoder().encode(payload))
    if (!ok) return 0
    const { uid, exp } = JSON.parse(new TextDecoder().decode(b64urlToBytes(payload))) as { uid?: number; exp?: number }
    return uid && typeof exp === 'number' && exp > Date.now() ? uid : 0
  } catch { return 0 }
}

// The Batch tool (Adobe Stock Template CSV) is served from the bappi-template-csv project through a
// rewrite in next.config.mjs. Only admins and accounts the super admin approved (lib/batch-access.ts)
// may open it; everyone else is sent to /batch, where they can ask for access.
const BATCH_TOOL = '/tools/adobe-stock-template-csv'
async function mayUseBatch(uid: number) {
  const url = process.env.DATABASE_URL
  if (!url) return false
  const db = neon(url)
  try {
    const rows = await db`SELECT u.role, u.status, b.status AS batch FROM app_users u LEFT JOIN batch_access b ON b.user_id = u.id WHERE u.id = ${uid}`
    const row = rows[0]
    return Boolean(row) && row.status === 'active' && (row.role === 'admin' || row.role === 'super_admin' || row.batch === 'approved')
  } catch {
    // batch_access does not exist until the first request; admins still get in.
    const rows = await db`SELECT role, status FROM app_users WHERE id = ${uid}`.catch(() => [])
    const row = rows[0]
    return Boolean(row) && row.status === 'active' && (row.role === 'admin' || row.role === 'super_admin')
  }
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  if ((request.method === 'GET' || request.method === 'HEAD') && OPEN_GET.includes(pathname)) return NextResponse.next()
  if (OPEN_SELF_CHECKED.includes(pathname)) return NextResponse.next()
  if (OPEN_EXACT.includes(pathname) || OPEN_PREFIX.some(p => pathname === p || pathname.startsWith(p.endsWith('/') ? p : `${p}/`))) return NextResponse.next()
  const uid = await sessionUid(request.cookies.get('dx_session')?.value)
  if (pathname === BATCH_TOOL || pathname.startsWith(`${BATCH_TOOL}/`)) {
    if (uid && await mayUseBatch(uid)) return NextResponse.next()
    if (pathname.startsWith(`${BATCH_TOOL}/registry`)) return NextResponse.json({ error: 'No access.' }, { status: 403 })
    return NextResponse.redirect(new URL(uid ? '/batch' : '/login?next=%2Fbatch', request.url))
  }
  if (uid) return NextResponse.next()
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const login = new URL('/login', request.url)
  if (pathname !== '/') login.searchParams.set('next', `${pathname}${search}`)
  return NextResponse.redirect(login)
}

// Skip Next.js internals and files with an extension (logo, icons, images).
export const config = { matcher: ['/((?!_next/|.*\\.[a-zA-Z0-9]+$).*)'] }

import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { CHAT_ORIGIN } from './chat-origin'
import { findUserById, type Role, type User } from './users'

const COOKIE = 'dx_session'
// With ALPHA 12 on its own address (chat.bappi.online) the session is kept in SHARED_COOKIE, set for bappi.online and its
// subdomains so the chat knows who is signed in. It has its own name so it never collides with an older dx_session.
export const SHARED_COOKIE = 'dx_s'
const rawCookie = async () => { const jar = await cookies(); return jar.get(SHARED_COOKIE)?.value || jar.get(COOKIE)?.value || '' }
const MAX_AGE = 60 * 60 * 24 * 30 // 30 days

function secret() {
  const value = process.env.AUTH_SECRET
  if (!value || value.length < 32) throw new Error('AUTH_SECRET is not set')
  return value
}
const sign = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url')

export async function startSession(user: User) {
  const now = Date.now()
  const payload = Buffer.from(JSON.stringify({ uid: user.id, sv: user.sessionVersion ?? 0, iat: now, exp: now + MAX_AGE * 1000 })).toString('base64url')
  const jar = await cookies()
  const domain = await sharedDomain()
  const value = `${payload}.${sign(payload)}`, base = { httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/', maxAge: MAX_AGE }
  if (domain) { jar.set(SHARED_COOKIE, value, { ...base, domain }); jar.delete(COOKIE) }
  else jar.set(COOKIE, value, base)
}

// Other addresses (previews, *.vercel.app) keep a cookie of their own.
export async function sharedDomain() {
  if (!CHAT_ORIGIN) return ''
  const host = ((await headers()).get('host') ?? '').split(':')[0].toLowerCase()
  return host === 'bappi.online' || host.endsWith('.bappi.online') ? 'bappi.online' : ''
}

export async function endSession() {
  const jar = await cookies()
  jar.delete(COOKIE)
  if (jar.get(SHARED_COOKIE) || await sharedDomain()) jar.set(SHARED_COOKIE, '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 0, domain: 'bappi.online' })
}

// The signed-in user, read fresh from the database so role changes and blocks apply at once.
export async function currentUser(): Promise<User | null> {
  const raw = await rawCookie()
  if (!raw) return null
  const [payload, signature] = raw.split('.')
  if (!payload || !signature) return null
  try {
    const expected = Buffer.from(sign(payload))
    const given = Buffer.from(signature)
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
    const { uid, exp, sv = 0 } = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { uid: number; exp: number; sv?: number }
    if (!uid || exp < Date.now()) return null
    const user = await findUserById(uid)
    // "Log out everywhere", a block or a new password raise the account's session version: older cookies stop here.
    return user && user.status === 'active' && sv === (user.sessionVersion ?? 0) ? user : null
  } catch {
    return null
  }
}

// Whose session this is, without asking the database (the signature and the date are still checked). Only for things
// that need no up-to-date account, such as which remembered chats this browser may show first.
export async function signedInId() {
  const [payload, signature] = (await rawCookie()).split('.')
  try {
    const a = Buffer.from(sign(payload)), b = Buffer.from(signature)
    if (a.length !== b.length || !timingSafeEqual(a, b)) return 0
    const { uid, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { uid: number; exp: number }
    return uid && exp > Date.now() ? uid : 0
  } catch { return 0 }
}

// How long ago this browser signed in, in minutes (cookies from before this was recorded count from their start).
// Risky super admin tools (the database console, full backups) ask for a sign-in within the last few hours.
export async function sessionAgeMinutes() {
  const [payload] = (await rawCookie()).split('.')
  try {
    const { iat, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { iat?: number; exp: number }
    const started = iat ?? exp - MAX_AGE * 1000
    return Math.max(0, (Date.now() - started) / 60000)
  } catch { return Infinity }
}
export const FRESH_MINUTES = 12 * 60

export const isAdmin = (role?: Role) => role === 'admin' || role === 'super_admin'

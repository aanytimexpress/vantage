import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { sql } from './db'

// Template Studio (the cm-factory app) lives behind a super-admin-only PIN lock at STUDIO_BASE.
// proxy.ts lets a request through to the studio only with a valid studio pass cookie (see passCookie).
export const STUDIO_BASE = process.env.STUDIO_BASE || '/studio-124a1a2af74e'
export const STUDIO_PASS_COOKIE = 'studio_pass'
export const PASS_HOURS = 12

const scrypt = promisify(scryptCb) as (pin: string, salt: Buffer, len: number) => Promise<Buffer>

let ready: Promise<unknown> | null = null
async function ensureTable() {
  ready ??= sql()`CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`
    .catch(error => { ready = null; throw error })
  await ready
}
async function read(key: string) {
  await ensureTable()
  const rows = await sql()`SELECT value FROM app_settings WHERE key = ${key}`
  return (rows[0]?.value as string | undefined) ?? null
}
async function write(key: string, value: string) {
  await ensureTable()
  await sql()`INSERT INTO app_settings (key, value) VALUES (${key}, ${value}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`
}

export const validPin = (pin: unknown): pin is string => typeof pin === 'string' && /^\d{4,8}$/.test(pin)
export const pinIsSet = async () => Boolean(await read('studio_pin'))

export async function setPin(pin: string) {
  const salt = randomBytes(16)
  const hash = await scrypt(pin, salt, 32)
  await write('studio_pin', `${salt.toString('base64')}.${hash.toString('base64')}`)
  await write('studio_pin_fails', JSON.stringify({ n: 0, until: 0 }))
}

/** Checks the PIN. After 5 wrong tries the lock refuses every PIN for 15 minutes. */
export async function checkPin(pin: string): Promise<{ ok: boolean; lockedFor?: number }> {
  const stored = await read('studio_pin')
  if (!stored) return { ok: false }
  const fails = JSON.parse((await read('studio_pin_fails')) ?? '{"n":0,"until":0}') as { n: number; until: number }
  if (fails.until > Date.now()) return { ok: false, lockedFor: Math.ceil((fails.until - Date.now()) / 60000) }
  const [salt, hash] = stored.split('.')
  const given = await scrypt(pin, Buffer.from(salt, 'base64'), 32)
  const ok = timingSafeEqual(given, Buffer.from(hash, 'base64'))
  if (ok) { await write('studio_pin_fails', JSON.stringify({ n: 0, until: 0 })); return { ok } }
  const n = fails.n + 1
  await write('studio_pin_fails', JSON.stringify(n >= 5 ? { n: 0, until: Date.now() + 15 * 60000 } : { n, until: 0 }))
  return { ok: false, lockedFor: n >= 5 ? 15 : undefined }
}

// The pass is checked by the studio itself (cm-factory, lib/studio-pass.ts), so it is signed with the secret both
// projects share (STUDIO_SSO_SECRET), not with this site's session secret.
function passSecret() {
  const value = process.env.STUDIO_SSO_SECRET
  if (!value || value.length < 32) throw new Error('STUDIO_SSO_SECRET is not set')
  return value
}

/** Signed pass for the super admin who entered the PIN: the studio lets in only requests that carry it. */
export function passCookie(uid: number) {
  const payload = Buffer.from(JSON.stringify({ uid, scope: 'studio', exp: Date.now() + PASS_HOURS * 3600_000 })).toString('base64url')
  const sig = createHmac('sha256', passSecret()).update(`studio:${payload}`).digest('base64url')
  return `${payload}.${sig}`
}

/** True when this browser already holds a valid pass (the admin Studio page then offers "Open Studio"). */
export function passValid(raw: string | undefined, uid: number) {
  if (!raw) return false
  const [payload, sig] = raw.split('.')
  if (!payload || !sig) return false
  try {
    const expected = createHmac('sha256', passSecret()).update(`studio:${payload}`).digest('base64url')
    if (expected.length !== sig.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return false
    const p = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { uid?: number; scope?: string; exp?: number }
    return p.scope === 'studio' && p.uid === uid && typeof p.exp === 'number' && p.exp > Date.now()
  } catch { return false }
}

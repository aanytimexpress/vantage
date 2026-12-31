import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { sql } from './db'
import { setupOnce } from './schema'

const scrypt = promisify(scryptCb) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>

export const SUPER_ADMIN_EMAIL = 'aanytime.xpress@gmail.com'
export type Role = 'super_admin' | 'admin' | 'user'
export type User = { id: number; email: string; name: string; role: Role; status: 'active' | 'blocked'; createdAt: string; lastLoginAt: string | null; sessionVersion?: number }
type Purpose = 'signup' | 'reset'

const CODE_MINUTES = 10
const CODE_MAX_ATTEMPTS = 5
const RESEND_SECONDS = 60
const DAILY_CODES_PER_EMAIL = 10
const MAX_FAILED_LOGINS = 5
const LOCK_MINUTES = 15

export const normalizeEmail = (value: string) => value.trim().toLowerCase()
export const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) && value.length <= 200
export const passwordProblem = (value: string) => value.length < 8 ? 'Use at least 8 characters for the password.' : value.length > 200 ? 'That password is too long.' : null

export class AuthError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

let ready: Promise<unknown> | null = null
export async function ensureUserTables() {
  ready ??= setupOnce('users', async () => {
    await sql()`CREATE TABLE IF NOT EXISTS app_users (
      id serial PRIMARY KEY,
      email text NOT NULL UNIQUE,
      name text NOT NULL,
      role text NOT NULL DEFAULT 'user',
      status text NOT NULL DEFAULT 'active',
      created_at timestamptz NOT NULL DEFAULT now(),
      last_login_at timestamptz
    )`
    await sql()`ALTER TABLE app_users ADD COLUMN IF NOT EXISTS password_hash text`
    await sql()`ALTER TABLE app_users ADD COLUMN IF NOT EXISTS failed_logins int NOT NULL DEFAULT 0`
    await sql()`ALTER TABLE app_users ADD COLUMN IF NOT EXISTS locked_until timestamptz`
    await sql()`ALTER TABLE app_users ADD COLUMN IF NOT EXISTS supabase_id text`
    // Raised to sign an account out everywhere: every session cookie made before stops working.
    await sql()`ALTER TABLE app_users ADD COLUMN IF NOT EXISTS session_version int NOT NULL DEFAULT 0`
    await sql()`CREATE TABLE IF NOT EXISTS login_codes (
      id serial PRIMARY KEY,
      email text NOT NULL,
      code_hash text NOT NULL,
      purpose text NOT NULL,
      name text,
      attempts int NOT NULL DEFAULT 0,
      used boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL
    )`
    await sql()`ALTER TABLE login_codes ADD COLUMN IF NOT EXISTS password_hash text`
    await sql()`CREATE INDEX IF NOT EXISTS login_codes_email_idx ON login_codes (email, created_at DESC)`
  }).catch(error => { ready = null; throw error })
  await ready
}

function toUser(row: Record<string, unknown>): User {
  return {
    id: row.id as number, email: row.email as string, name: row.name as string,
    role: row.role as Role, status: row.status as User['status'],
    createdAt: new Date(row.created_at as string).toISOString(),
    lastLoginAt: row.last_login_at ? new Date(row.last_login_at as string).toISOString() : null,
    sessionVersion: Number(row.session_version ?? 0),
  }
}

async function findRow(email: string) {
  await ensureUserTables()
  const rows = await sql()`SELECT * FROM app_users WHERE email = ${email}`
  return rows[0] ?? null
}
export async function findUserByEmail(email: string) {
  const row = await findRow(email)
  return row ? toUser(row) : null
}
export async function findUserById(id: number) {
  await ensureUserTables()
  const rows = await sql()`SELECT * FROM app_users WHERE id = ${id}`
  return rows[0] ? toUser(rows[0]) : null
}

// ---------- Passwords (scrypt, built into Node) ----------
export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  const key = await scrypt(password, salt, 64)
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`
}
async function passwordMatches(password: string, stored: string | null) {
  if (!stored) return false
  const [scheme, saltHex, keyHex] = stored.split('$')
  if (scheme !== 'scrypt' || !saltHex || !keyHex) return false
  const expected = Buffer.from(keyHex, 'hex')
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length)
  return timingSafeEqual(expected, actual)
}

// ---------- Email codes ----------
const hashCode = (email: string, code: string) => createHash('sha256').update(`${process.env.AUTH_SECRET ?? ''}:${email}:${code}`).digest('hex')

// Makes a 6-digit code. Call cancelCode if the email could not be sent, so the resend wait doesn't apply.
export async function createCode(email: string, purpose: Purpose, extra: { name?: string; passwordHash?: string } = {}) {
  await ensureUserTables()
  const recent = await sql()`SELECT created_at FROM login_codes WHERE email = ${email} AND created_at > now() - interval '1 day' ORDER BY created_at DESC`
  if (recent.length >= DAILY_CODES_PER_EMAIL) throw new AuthError(429, 'Too many codes for this email today. Try again tomorrow.')
  if (recent[0]) {
    const waited = (Date.now() - new Date(recent[0].created_at as string).getTime()) / 1000
    if (waited < RESEND_SECONDS) throw new AuthError(429, `Please wait ${Math.ceil(RESEND_SECONDS - waited)} seconds before asking for a new code.`)
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  await sql()`UPDATE login_codes SET used = true WHERE email = ${email} AND purpose = ${purpose} AND used = false`
  const rows = await sql()`INSERT INTO login_codes (email, code_hash, purpose, name, password_hash, expires_at)
    VALUES (${email}, ${hashCode(email, code)}, ${purpose}, ${extra.name ?? null}, ${extra.passwordHash ?? null}, now() + make_interval(mins => ${CODE_MINUTES}))
    RETURNING id`
  return { id: rows[0].id as number, code, minutes: CODE_MINUTES }
}

export async function cancelCode(id: number) {
  await sql()`DELETE FROM login_codes WHERE id = ${id}`
}

async function consumeCode(email: string, code: string, purpose: Purpose) {
  await ensureUserTables()
  const rows = await sql()`SELECT * FROM login_codes WHERE email = ${email} AND purpose = ${purpose} AND used = false ORDER BY created_at DESC LIMIT 1`
  const entry = rows[0]
  if (!entry) throw new AuthError(400, 'No active code for this email. Ask for a new one.')
  if (new Date(entry.expires_at as string).getTime() < Date.now()) throw new AuthError(400, 'This code has expired. Ask for a new one.')
  if ((entry.attempts as number) >= CODE_MAX_ATTEMPTS) throw new AuthError(400, 'Too many wrong tries. Ask for a new code.')
  const expected = Buffer.from(entry.code_hash as string, 'hex')
  const given = Buffer.from(hashCode(email, code.trim()), 'hex')
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    await sql()`UPDATE login_codes SET attempts = attempts + 1 WHERE id = ${entry.id}`
    const left = CODE_MAX_ATTEMPTS - (entry.attempts as number) - 1
    throw new AuthError(400, left > 0 ? `That code isn’t right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong tries. Ask for a new code.')
  }
  await sql()`UPDATE login_codes SET used = true WHERE id = ${entry.id}`
  return entry
}

// ---------- Flows ----------
const roleFor = (email: string): Role => email === SUPER_ADMIN_EMAIL ? 'super_admin' : 'user'

export async function startSignup(email: string, name: string, password: string) {
  const existing = await findRow(email)
  if (existing?.password_hash) throw new AuthError(409, 'This email already has an account. Sign in instead.')
  if (existing?.status === 'blocked') throw new AuthError(403, 'This account has been blocked. Contact the admin.')
  return createCode(email, 'signup', { name, passwordHash: await hashPassword(password) })
}

export async function finishSignup(email: string, code: string): Promise<User> {
  const entry = await consumeCode(email, code, 'signup')
  const name = (entry.name as string | null)?.trim() || email.split('@')[0]
  const passwordHash = entry.password_hash as string
  const existing = await findRow(email)
  if (existing) {
    // An older account without a password (from the first version) gets one now.
    const rows = await sql()`UPDATE app_users SET name = ${name}, password_hash = ${passwordHash}, role = ${email === SUPER_ADMIN_EMAIL ? 'super_admin' : existing.role}, last_login_at = now(), failed_logins = 0, locked_until = NULL WHERE id = ${existing.id} RETURNING *`
    return toUser(rows[0])
  }
  const rows = await sql()`INSERT INTO app_users (email, name, role, password_hash, last_login_at)
    VALUES (${email}, ${name}, ${roleFor(email)}, ${passwordHash}, now()) RETURNING *`
  return toUser(rows[0])
}

export async function signIn(email: string, password: string): Promise<User> {
  const row = await findRow(email)
  if (!row || !row.password_hash) throw new AuthError(401, 'Email or password is wrong.')
  if (row.status === 'blocked') throw new AuthError(403, 'This account has been blocked. Contact the admin.')
  if (row.locked_until && new Date(row.locked_until as string).getTime() > Date.now()) {
    const minutes = Math.ceil((new Date(row.locked_until as string).getTime() - Date.now()) / 60000)
    throw new AuthError(429, `Too many wrong passwords. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}, or reset your password.`)
  }
  if (!(await passwordMatches(password, row.password_hash as string))) {
    const failed = (row.failed_logins as number) + 1
    if (failed >= MAX_FAILED_LOGINS) {
      await sql()`UPDATE app_users SET failed_logins = 0, locked_until = now() + make_interval(mins => ${LOCK_MINUTES}) WHERE id = ${row.id}`
      throw new AuthError(429, `Too many wrong passwords. Try again in ${LOCK_MINUTES} minutes, or reset your password.`)
    }
    await sql()`UPDATE app_users SET failed_logins = ${failed} WHERE id = ${row.id}`
    throw new AuthError(401, 'Email or password is wrong.')
  }
  const rows = await sql()`UPDATE app_users SET failed_logins = 0, locked_until = NULL, last_login_at = now(), role = ${email === SUPER_ADMIN_EMAIL ? 'super_admin' : row.role} WHERE id = ${row.id} RETURNING *`
  return toUser(rows[0])
}

// Only sends a code when the account exists; the reply is the same either way.
export async function startReset(email: string) {
  const row = await findRow(email)
  if (!row || !row.password_hash || row.status === 'blocked') return null
  return createCode(email, 'reset')
}

export async function finishReset(email: string, code: string, password: string): Promise<User> {
  await consumeCode(email, code, 'reset')
  const row = await findRow(email)
  if (!row) throw new AuthError(404, 'No account with this email.')
  const rows = await sql()`UPDATE app_users SET password_hash = ${await hashPassword(password)}, failed_logins = 0, locked_until = NULL, last_login_at = now() WHERE id = ${row.id} RETURNING *`
  return toUser(rows[0])
}

// Google already confirmed the email, so the account is created or opened straight away.
export async function signInWithGoogle(email: string, name: string): Promise<User> {
  const row = await findRow(email)
  if (row) {
    if (row.status === 'blocked') throw new AuthError(403, 'This account has been blocked. Contact the admin.')
    const rows = await sql()`UPDATE app_users SET last_login_at = now(), failed_logins = 0, locked_until = NULL,
      role = ${email === SUPER_ADMIN_EMAIL ? 'super_admin' : row.role} WHERE id = ${row.id} RETURNING *`
    return toUser(rows[0])
  }
  const rows = await sql()`INSERT INTO app_users (email, name, role, last_login_at)
    VALUES (${email}, ${name.slice(0, 80)}, ${roleFor(email)}, now()) RETURNING *`
  return toUser(rows[0])
}

// ---------- Supabase accounts ----------
// The password lives in Supabase; this table keeps the role and status for the site.
export async function linkSupabaseUser(email: string, name: string, supabaseId: string): Promise<User> {
  const row = await findRow(email)
  if (row) {
    if (row.status === 'blocked') throw new AuthError(403, 'This account has been blocked. Contact the admin.')
    const rows = await sql()`UPDATE app_users SET supabase_id = ${supabaseId}, last_login_at = now(),
      role = ${email === SUPER_ADMIN_EMAIL ? 'super_admin' : row.role} WHERE id = ${row.id} RETURNING *`
    return toUser(rows[0])
  }
  const rows = await sql()`INSERT INTO app_users (email, name, role, supabase_id, last_login_at)
    VALUES (${email}, ${name.slice(0, 80) || email.split('@')[0]}, ${roleFor(email)}, ${supabaseId}, now()) RETURNING *`
  return toUser(rows[0])
}

export async function supabaseIdFor(id: number) {
  await ensureUserTables()
  const rows = await sql()`SELECT supabase_id FROM app_users WHERE id = ${id}`
  return (rows[0]?.supabase_id as string | null) ?? null
}

export async function checkNotBlocked(email: string) {
  const row = await findRow(email)
  if (row?.status === 'blocked') throw new AuthError(403, 'This account has been blocked. Contact the admin.')
}

export function temporaryPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  return Array.from({ length: 12 }, () => chars[randomInt(0, chars.length)]).join('') + randomInt(10, 99)
}

// ---------- Admin ----------
export async function listUsers() {
  await ensureUserTables()
  const rows = await sql()`SELECT * FROM app_users ORDER BY (role = 'super_admin') DESC, (role = 'admin') DESC, created_at ASC`
  return rows.map(toUser)
}

export async function updateUser(id: number, changes: { role?: Role; status?: User['status'] }) {
  const target = await findUserById(id)
  if (!target) throw new AuthError(404, 'User not found.')
  if (target.email === SUPER_ADMIN_EMAIL) throw new AuthError(400, 'The main admin can’t be changed.')
  if (changes.role === 'super_admin') throw new AuthError(400, 'There is only one main admin.')
  // A block also ends the sessions that account already has.
  const rows = await sql()`UPDATE app_users SET role = ${changes.role ?? target.role}, status = ${changes.status ?? target.status},
    session_version = session_version + ${changes.status === 'blocked' && target.status !== 'blocked' ? 1 : 0} WHERE id = ${id} RETURNING *`
  return toUser(rows[0])
}

export async function deleteUser(id: number) {
  const target = await findUserById(id)
  if (!target) throw new AuthError(404, 'User not found.')
  if (target.email === SUPER_ADMIN_EMAIL) throw new AuthError(400, 'The main admin can’t be removed.')
  await sql()`DELETE FROM app_users WHERE id = ${id}`
}

// Signs an account out on every device (the cookie of this browser too; the caller starts a fresh one if needed).
export async function endAllSessions(id: number) {
  await ensureUserTables()
  const rows = await sql()`UPDATE app_users SET session_version = session_version + 1 WHERE id = ${id} RETURNING *`
  return rows[0] ? toUser(rows[0]) : null
}

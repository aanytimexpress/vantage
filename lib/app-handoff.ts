import { createHash, randomBytes } from 'node:crypto'
import { sql } from './db'

// Google blocks its sign-in page inside an app's own web view, so the BAPPI Android app opens Google in the
// phone's browser tab instead. When that finishes, the browser holds the session, not the app. This hands it
// over: a one-time code, good for two minutes, that only the app which started the sign-in can use (it proves
// that with the secret behind APP_COOKIE's challenge, the way PKCE does).
export const APP_COOKIE = 'dx_app'
export const validChallenge = (v: string | null | undefined): v is string => !!v && /^[A-Za-z0-9_-]{43}$/.test(v)
const hash = (v: string) => createHash('sha256').update(v).digest('base64url')

let ready: Promise<unknown> | null = null
const table = () => (ready ??= sql()`CREATE TABLE IF NOT EXISTS app_handoff (
  code_hash text PRIMARY KEY, user_id integer NOT NULL, challenge text NOT NULL, next text NOT NULL DEFAULT '/',
  expires_at timestamptz NOT NULL, used_at timestamptz)`)

export async function createHandoff(userId: number, challenge: string, next: string) {
  await table()
  const code = randomBytes(32).toString('base64url')
  await sql()`DELETE FROM app_handoff WHERE expires_at < now() - interval '1 day'`
  await sql()`INSERT INTO app_handoff (code_hash, user_id, challenge, next, expires_at) VALUES (${hash(code)}, ${userId}, ${challenge}, ${next}, now() + interval '2 minutes')`
  return code
}

// Used once: the row is marked used in the same statement that reads it.
export async function redeemHandoff(code: string, verifier: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(code) || !/^[A-Za-z0-9_-]{43,128}$/.test(verifier)) return null
  await table()
  const rows = await sql()`UPDATE app_handoff SET used_at = now() WHERE code_hash = ${hash(code)} AND used_at IS NULL AND expires_at > now() RETURNING user_id, challenge, next` as { user_id: number; challenge: string; next: string }[]
  const row = rows[0]
  if (!row || row.challenge !== hash(verifier)) return null
  return { userId: row.user_id, next: row.next }
}

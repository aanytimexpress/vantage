import { createHash } from 'node:crypto'
import { sql } from './db'

// A rate limit kept in the database, so it holds across every server Vercel runs (a limit kept in memory only
// counts the requests that happen to reach one server). Keys are hashed: no address or email is stored here.
let ready: Promise<unknown> | null = null
const table = () => (ready ??= sql()`CREATE TABLE IF NOT EXISTS rate_hits (key text NOT NULL, at timestamptz NOT NULL DEFAULT now())`
  .then(() => sql()`CREATE INDEX IF NOT EXISTS rate_hits_key_at ON rate_hits (key, at)`)
  .catch(error => { ready = null; throw error }))

const hashKey = (key: string) => createHash('sha256').update(`${process.env.AUTH_SECRET ?? ''}:rate:${key}`).digest('base64url').slice(0, 32)

/** Counts one try for `key`. False when there were already `limit` tries in the last `seconds`. */
export async function allow(key: string, limit: number, seconds: number) {
  try {
    await table()
    const k = hashKey(key)
    const rows = await sql()`SELECT count(*)::int AS n FROM rate_hits WHERE key = ${k} AND at > now() - make_interval(secs => ${seconds})`
    if ((rows[0]?.n as number) >= limit) return false
    await sql()`INSERT INTO rate_hits (key) VALUES (${k})`
    if (Math.random() < 0.02) await sql()`DELETE FROM rate_hits WHERE at < now() - interval '2 days'`
    return true
  } catch (error) {
    console.error('Rate limit check failed', error)
    return true // a database hiccup must not lock everyone out
  }
}

/** The caller's address as Vercel reports it. */
export const clientIp = (request: Request) => (request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') ?? '').split(',')[0] || 'unknown').trim()

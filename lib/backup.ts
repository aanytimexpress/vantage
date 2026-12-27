import { createHash } from 'node:crypto'
import { gunzipSync, gzipSync } from 'node:zlib'
import { del, get, list, put } from '@vercel/blob'
import { sql } from './db'

// Backups of the whole database, kept in the private Blob store "bappi-backups", apart from the database itself.
// - While the site is in use, a new one every hour (started by the presence ping, see maybeBackup).
// - The PC script fetches its own copy every 10 minutes (app/api/admin/backup), which is not stored here.
// - Every night one more from the nightly cron, used or not.
// Neon keeps its own second-by-second history for the last 6 hours (free plan), so the two overlap.
// Kept: everything from the last 7 days, then one a day for 90 days, then one a month for good.

// Short-lived rows that are never worth restoring: one-time sign-in codes and who is online right now.
export const SKIP = new Set(['login_codes', 'presence'])
const PREFIX = 'db/'
const EVERY_HOURS = 1

export type Backup = { site: string; createdAt: string; skipped: string[]; tables: Record<string, { count: number; rows: unknown[] }>; marks?: Record<string, string> }

// The newest backup this server made or read, to build the next one on.
let base: Backup | null = null
async function lastBackup(): Promise<Backup | null> {
  if (base) return base
  try {
    // the name comes from the database, not from listing the store: listing has a small monthly allowance
    const path = String((await sql()`SELECT value FROM app_settings WHERE key = 'backup_file'`)[0]?.value ?? '')
    const bytes = path ? await readBackup(path) : null
    const b = bytes ? JSON.parse(Buffer.from(bytes).toString()) as Backup : null
    return b?.marks ? b : null
  } catch { return null } // then every table is read
}

// Every table as JSON, all read in one read-only snapshot, so the tables always fit each other.
// The database compares a fingerprint of each table's whole content with the last backup and only hands over the
// tables that changed; the others are taken from that backup. The PC asks every 10 minutes, and the free database
// plan stops the whole site when more than 5 GB leaves it in a month.
export async function makeBackup(): Promise<Backup> {
  const db = sql(), last = await lastBackup()
  const found = await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`) as { table_name: string }[]
  const names = found.map(t => t.table_name).filter(n => !SKIP.has(n))
  const results = await db.transaction(names.flatMap(n => {
    const t = `"${n.replace(/"/g, '""')}"`, mark = `(SELECT count(*)::text || ':' || coalesce(md5(string_agg(md5(row_::text), '' ORDER BY md5(row_::text))), '') FROM ${t} AS row_)`
    return [db.query(`SELECT ${mark} AS mark`), db.query(`SELECT * FROM ${t} WHERE ${mark} IS DISTINCT FROM $1::text`, [last?.tables[n] ? last.marks?.[n] ?? null : null])]
  }), { isolationLevel: 'RepeatableRead', readOnly: true }) as unknown[][]
  const tables: Backup['tables'] = {}, marks: Record<string, string> = {}
  names.forEach((n, i) => {
    const mark = String((results[i * 2][0] as { mark: string }).mark), old = last?.tables[n]
    marks[n] = mark
    tables[n] = old && last?.marks?.[n] === mark ? old : { count: results[i * 2 + 1].length, rows: results[i * 2 + 1] }
    if (tables[n].count !== Number(mark.split(':')[0])) throw new Error(`The backup of ${n} is not complete.`)
  })
  // as plain JSON, so a table kept from before looks exactly like one read now
  base = JSON.parse(JSON.stringify({ site: 'bappi.online', createdAt: new Date().toISOString(), skipped: [...SKIP], tables, marks })) as Backup
  return base
}

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')

// Takes a backup, stores it under a new name (nothing is ever overwritten) and reads it back to prove it is whole.
export async function storeBackup() {
  const data = await makeBackup()
  const rows = Object.values(data.tables).reduce((n, t) => n + t.count, 0)
  if (!data.tables.app_users?.count) throw new Error('The backup has no accounts in it, so it was not stored.')
  const json = Buffer.from(JSON.stringify(data))
  const path = `${PREFIX}${data.createdAt.replace(/:/g, '-')}.json.gz`
  await put(path, gzipSync(json), { access: 'private', addRandomSuffix: false, allowOverwrite: false, contentType: 'application/gzip' })
  const back = await readBackup(path)
  if (!back || sha(back) !== sha(json)) throw new Error('The stored backup did not match what was written.')
  await sql()`INSERT INTO app_settings (key, value) VALUES ('backup_file', ${path}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`
  return { path, rows, tables: Object.keys(data.tables).length, bytes: json.length }
}

// The JSON of a stored backup, or null when there is none by that name.
export async function readBackup(path: string): Promise<Uint8Array | null> {
  if (!path.startsWith(PREFIX)) return null
  const res = await get(path, { access: 'private', useCache: false })
  if (!res || res.statusCode !== 200) return null
  return gunzipSync(Buffer.from(await new Response(res.stream).arrayBuffer()))
}

export async function listBackups() {
  const out: { path: string; size: number; at: string }[] = []
  let cursor: string | undefined
  do {
    const page = await list({ prefix: PREFIX, limit: 1000, cursor })
    for (const b of page.blobs) out.push({ path: b.pathname, size: b.size, at: b.pathname.slice(PREFIX.length, PREFIX.length + 10) })
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)
  return out.sort((a, b) => b.path.localeCompare(a.path))
}

// Which backups can go: older than 7 days and not the first of their day, or older than 90 days and not the first of their month.
export function expired(paths: string[], now = new Date()): string[] {
  const day = (p: string) => p.slice(PREFIX.length, PREFIX.length + 10)
  const age = (p: string) => (now.getTime() - Date.parse(day(p))) / 86400000
  const days = new Set<string>(), months = new Set<string>()
  return [...paths].sort().filter(p => {
    const d = day(p), a = age(p)
    if (!Number.isFinite(a)) return false // not a name this file wrote: leave it alone
    const firstOfDay = !days.has(d), firstOfMonth = !months.has(d.slice(0, 7))
    days.add(d); months.add(d.slice(0, 7))
    return a > 90 ? !firstOfMonth : a > 7 ? !firstOfDay : false
  })
}

export async function pruneBackups() {
  const old = expired((await listBackups()).map(b => b.path))
  if (old.length) await del(old)
  return old.length
}

// Called on ordinary site traffic. Only one request an hour wins the database row and takes the backup.
let checked = 0
export async function maybeBackup() {
  if (process.env.VERCEL_ENV !== 'production' || Date.now() - checked < 5 * 60000) return
  checked = Date.now()
  try {
    const won = await sql()`INSERT INTO app_settings (key, value) VALUES ('backup_last', 'started')
      ON CONFLICT (key) DO UPDATE SET value = 'started', updated_at = now()
      WHERE app_settings.updated_at < now() - make_interval(hours => ${EVERY_HOURS}) RETURNING key`
    if (!won.length) return
    try {
      const b = await storeBackup()
      await sql()`UPDATE app_settings SET value = ${`${b.path} (${b.rows} rows)`} WHERE key = 'backup_last'`
    } catch (error) {
      // Try again in about 15 minutes instead of waiting for the next hour.
      await sql()`UPDATE app_settings SET value = 'failed', updated_at = now() - make_interval(hours => ${EVERY_HOURS}) + interval '15 minutes' WHERE key = 'backup_last'`
      throw error
    }
  } catch (error) { console.error('Automatic backup failed', error) }
}

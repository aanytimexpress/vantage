import { createHash, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NextResponse } from 'next/server'
import { listBackups, makeBackup, readBackup, storeBackup } from '@/lib/backup'
import { sql } from '@/lib/db'
import { currentUser, FRESH_MINUTES, sessionAgeMinutes } from '@/lib/session'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// The super admin (Download backup button) or the daily backup job, which sends the BACKUP_KEY
// environment variable in the x-backup-key header. proxy.ts lets this path through so the job
// can reach it without a session; every other caller gets 403 here.
async function allowed(request: Request) {
  const key = process.env.BACKUP_KEY ?? ''
  const sent = request.headers.get('x-backup-key') ?? ''
  if (key.length >= 32 && sent.length === key.length && timingSafeEqual(Buffer.from(sent), Buffer.from(key))) return true
  const me = await currentUser().catch(() => null)
  // The super admin by session: a full copy of every account and table also needs a sign-in within the last 12 hours.
  return me?.role === 'super_admin' && await sessionAgeMinutes() <= FRESH_MINUTES
}

// A download with its SHA-256, so the PC script and the admin page can prove the copy is whole before they replace the
// old one. Sent in pieces: Vercel limits an answer sent in one go to 4.5 MB.
function file(bytes: Uint8Array, name: string, type = 'application/json; charset=utf-8', extra: Record<string, string> = {}) {
  let at = 0
  const body = new ReadableStream<Uint8Array>({ pull(c) { if (at >= bytes.length) { c.close(); return } c.enqueue(bytes.slice(at, at += 256 * 1024)) } })
  return new NextResponse(body, { headers: { 'content-type': type, 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'no-store, no-transform', 'x-content-sha256': createHash('sha256').update(bytes).digest('hex'), ...extra } })
}
// The commit that is live, and when the PC script last saved a copy.
const codeSha = () => process.env.VERCEL_GIT_COMMIT_SHA ?? 'local'

// Every table in the database as JSON: accounts, tools and site settings, the Software Library,
// team hours scans, metadata history, ReelFly orders and licenses, and usage counters.
// ?list=1 names the stored cloud backups, ?file=<name> downloads one of them, ?info=1 says which code is live and
// when the PC last saved a copy, ?code=1 downloads that code. from=pc marks a visit by the PC script.
export async function GET(request: Request) {
  if (!(await allowed(request))) return NextResponse.json({ error: 'Super admin only. If you are the super admin, sign out and sign in again (needed every 12 hours for backups).' }, { status: 403 })
  const p = new URL(request.url).searchParams
  try {
    if (p.get('list')) return NextResponse.json({ backups: await listBackups() })
    if (p.get('info')) {
      const [row] = await sql()`SELECT value, updated_at FROM app_settings WHERE key = 'backup_pc'`
      return NextResponse.json({ sha: codeSha(), pcAt: row ? new Date(row.updated_at as string).toISOString() : null })
    }
    if (p.get('code')) return file(await readFile(join(process.cwd(), '.site-code/site-code.zip')), `bappi-site-code-${codeSha().slice(0, 7)}.zip`, 'application/zip', { 'x-code-sha': codeSha() })
    const name = p.get('file')
    if (name) {
      const stored = await readBackup(name)
      return stored ? file(stored, `bappi-data-${name.slice(3, 22)}.json`) : NextResponse.json({ error: 'No backup by that name.' }, { status: 404 })
    }
    const data = await makeBackup()
    const rows = Object.values(data.tables).reduce((n, t) => n + t.count, 0)
    if (p.get('from') === 'pc') await sql()`INSERT INTO app_settings (key, value) VALUES ('backup_pc', ${`${rows} rows`}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`
    return file(Buffer.from(JSON.stringify(data, null, 1)), `bappi-data-${data.createdAt.slice(0, 10)}.json`, undefined, { 'x-rows': String(rows) })
  } catch (error) {
    console.error('Backup failed', error)
    return NextResponse.json({ error: 'Backup failed. Try again in a minute.' }, { status: 500 })
  }
}

// Takes a cloud backup right now.
export async function POST(request: Request) {
  if (!(await allowed(request))) return NextResponse.json({ error: 'Super admin only. If you are the super admin, sign out and sign in again (needed every 12 hours for backups).' }, { status: 403 })
  try { return NextResponse.json(await storeBackup()) }
  catch (error) {
    console.error('Cloud backup failed', error)
    return NextResponse.json({ error: 'Cloud backup failed. Try again in a minute.' }, { status: 500 })
  }
}

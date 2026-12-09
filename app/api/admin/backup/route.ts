import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { currentUser } from '@/lib/session'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Short-lived rows that are never worth restoring: one-time sign-in codes and who is online right now.
const SKIP = new Set(['login_codes', 'presence'])

// The super admin (Download backup button) or the daily backup job, which sends the BACKUP_KEY
// environment variable in the x-backup-key header. proxy.ts lets this path through so the job
// can reach it without a session; every other caller gets 403 here.
async function allowed(request: Request) {
  const key = process.env.BACKUP_KEY ?? ''
  const sent = request.headers.get('x-backup-key') ?? ''
  if (key.length >= 32 && sent.length === key.length && timingSafeEqual(Buffer.from(sent), Buffer.from(key))) return true
  const me = await currentUser().catch(() => null)
  return me?.role === 'super_admin'
}

// Every table in the database as JSON: accounts, tools and site settings, the Software Library,
// team hours scans, metadata history, ReelFly orders and licenses, and usage counters.
export async function GET(request: Request) {
  if (!(await allowed(request))) return NextResponse.json({ error: 'Super admin only.' }, { status: 403 })
  try {
    const db = sql()
    const list = await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`) as { table_name: string }[]
    const tables: Record<string, { count: number; rows: unknown[] }> = {}
    for (const { table_name: name } of list) {
      if (SKIP.has(name)) continue
      const rows = await db.query(`SELECT * FROM "${name.replace(/"/g, '""')}"`) as unknown[]
      tables[name] = { count: rows.length, rows }
    }
    const now = new Date()
    const day = now.toISOString().slice(0, 10)
    return new NextResponse(JSON.stringify({ site: 'bappi.online', createdAt: now.toISOString(), skipped: [...SKIP], tables }, null, 1), {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': `attachment; filename="bappi-data-${day}.json"`,
        'cache-control': 'no-store',
      },
    })
  } catch (error) {
    console.error('Backup failed', error)
    return NextResponse.json({ error: 'Backup failed. Try again in a minute.' }, { status: 500 })
  }
}

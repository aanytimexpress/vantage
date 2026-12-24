import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { listBackups, makeBackup, readBackup, storeBackup } from '@/lib/backup'
import { currentUser } from '@/lib/session'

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
  return me?.role === 'super_admin'
}

const file = (body: BodyInit, day: string) => new NextResponse(body, {
  headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': `attachment; filename="bappi-data-${day}.json"`, 'cache-control': 'no-store' },
})

// Every table in the database as JSON: accounts, tools and site settings, the Software Library,
// team hours scans, metadata history, ReelFly orders and licenses, and usage counters.
// ?list=1 names the stored cloud backups, ?file=<name> downloads one of them.
export async function GET(request: Request) {
  if (!(await allowed(request))) return NextResponse.json({ error: 'Super admin only.' }, { status: 403 })
  const p = new URL(request.url).searchParams
  try {
    if (p.get('list')) return NextResponse.json({ backups: await listBackups() })
    const name = p.get('file')
    if (name) {
      const stored = await readBackup(name)
      return stored ? file(Buffer.from(stored), name.slice(3, 22)) : NextResponse.json({ error: 'No backup by that name.' }, { status: 404 })
    }
    const data = await makeBackup()
    return file(JSON.stringify(data, null, 1), data.createdAt.slice(0, 10))
  } catch (error) {
    console.error('Backup failed', error)
    return NextResponse.json({ error: 'Backup failed. Try again in a minute.' }, { status: 500 })
  }
}

// Takes a cloud backup right now.
export async function POST(request: Request) {
  if (!(await allowed(request))) return NextResponse.json({ error: 'Super admin only.' }, { status: 403 })
  try { return NextResponse.json(await storeBackup()) }
  catch (error) {
    console.error('Cloud backup failed', error)
    return NextResponse.json({ error: 'Cloud backup failed. Try again in a minute.' }, { status: 500 })
  }
}

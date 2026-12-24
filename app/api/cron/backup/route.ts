import { NextResponse } from 'next/server'
import { pruneBackups, storeBackup } from '@/lib/backup'
import { logActivity } from '@/lib/extras'

// Runs every night (see vercel.json): one backup of the whole database into the private Blob store, then old ones thinned out.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Not allowed.' }, { status: 401 })
  try {
    const b = await storeBackup()
    const removed = await pruneBackups().catch(error => { console.error('Thinning out backups failed', error); return 0 })
    await logActivity(null, 'Nightly backup', `${b.rows} rows in ${b.tables} tables`)
    return NextResponse.json({ ...b, removed })
  } catch (error) {
    console.error('Nightly backup failed', error)
    await logActivity(null, 'Nightly backup FAILED', error instanceof Error ? error.message.slice(0, 200) : 'unknown error').catch(() => {})
    return NextResponse.json({ error: 'Backup failed.' }, { status: 500 })
  }
}
export const dynamic = 'force-dynamic'
export const maxDuration = 60

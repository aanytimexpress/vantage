import { after, NextResponse } from 'next/server'
import { maybeBackup } from '@/lib/backup'
import { listOnline, touchPresence } from '@/lib/extras'
import { currentUser } from '@/lib/session'

// Public: who is on the site right now. Each open tab pings about every 25 seconds.
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { guestId?: string; page?: string }
  const me = await currentUser().catch(() => null)
  const guestId = typeof body.guestId === 'string' && /^[a-z0-9-]{8,64}$/i.test(body.guestId) ? body.guestId : null
  const key = me ? `user:${me.id}` : guestId ? `guest:${guestId}` : null
  const page = typeof body.page === 'string' ? body.page.slice(0, 60) : '/'
  after(maybeBackup) // after the answer is sent: a database backup, at most one every 3 hours
  try {
    if (key) await touchPresence(key, me?.id ?? null, page)
    return NextResponse.json(await listOnline())
  } catch (error) {
    console.error('Presence failed', error)
    return NextResponse.json({ users: [], guests: 0 })
  }
}
export async function GET() {
  try { return NextResponse.json(await listOnline()) } catch { return NextResponse.json({ users: [], guests: 0 }) }
}
export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { after, NextResponse } from 'next/server'
import { maybeBackup } from '@/lib/backup'
import { listOnline, touchPresence } from '@/lib/extras'
import { currentUser } from '@/lib/session'

// Who is on the site right now. Each open tab pings about every 25 seconds.
// Names, photos and pages go only to signed-in people; a visitor gets just the number (as "guests").
async function answer(signedIn: boolean) {
  const online = await listOnline()
  return NextResponse.json(signedIn ? online : { users: [], guests: online.users.length + online.guests })
}
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { guestId?: string; page?: string }
  const me = await currentUser().catch(() => null)
  const guestId = typeof body.guestId === 'string' && /^[a-z0-9-]{8,64}$/i.test(body.guestId) ? body.guestId : null
  const key = me ? `user:${me.id}` : guestId ? `guest:${guestId}` : null
  const page = typeof body.page === 'string' ? body.page.slice(0, 60) : '/'
  after(maybeBackup) // after the answer is sent: a database backup, at most one an hour
  try {
    if (key) await touchPresence(key, me?.id ?? null, page)
    return await answer(!!me)
  } catch (error) {
    console.error('Presence failed', error)
    return NextResponse.json({ users: [], guests: 0 })
  }
}
export async function GET() {
  try { return await answer(!!await currentUser().catch(() => null)) } catch { return NextResponse.json({ users: [], guests: 0 }) }
}
export const dynamic = 'force-dynamic'
export const maxDuration = 60

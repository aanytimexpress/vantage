import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { logActivity } from '@/lib/extras'
import { currentUser, endSession } from '@/lib/session'
import { STUDIO_PASS_COOKIE } from '@/lib/studio'
import { endAllSessions } from '@/lib/users'

// { everywhere: true } signs the account out on every phone, PC and app, not only this browser.
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { everywhere?: boolean }
  if (body.everywhere === true) {
    const me = await currentUser().catch(() => null)
    if (me) { await endAllSessions(me.id); await logActivity(me, 'Logged out on all devices').catch(() => {}) }
  }
  await endSession()
  const jar = await cookies()
  jar.delete(STUDIO_PASS_COOKIE) // signing out of the site also locks the Template Studio
  return NextResponse.json({ ok: true })
}
export const dynamic = 'force-dynamic'

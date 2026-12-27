import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/session'
import { incoming } from '@/lib/messages/calls'
import { ensureMessages, popupPrefs, touchPresence, unreadTotal } from '@/lib/messages/server'

// The number on the Messages link in the header. Signed-out visitors get 0.
export async function GET() {
  const me = await currentUser().catch(() => null)
  if (!me) return NextResponse.json({ unread: 0, signedIn: false })
  try {
    await ensureMessages()
    const [unread, popup, call] = await Promise.all([unreadTotal(me.id), popupPrefs(me.id), incoming(me.id).catch(() => null), touchPresence(me.id).catch(() => {})])
    return NextResponse.json({ unread, signedIn: true, ...popup, ringing: !!call }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch { return NextResponse.json({ unread: 0, signedIn: true }) }
}
export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/session'
import { groupCalls, incoming } from '@/lib/messages/calls'
import { ensureMessages, popupPrefs, touchPresence, unreadTotal } from '@/lib/messages/server'

// The number on the Messages link in the header. Signed-out visitors get 0.
export async function GET() {
  const me = await currentUser().catch(() => null)
  if (!me) return NextResponse.json({ unread: 0, signedIn: false })
  try {
    await ensureMessages()
    const [unread, popup, call, groups] = await Promise.all([unreadTotal(me.id), popupPrefs(me.id), incoming(me.id).catch(() => null), groupCalls(me.id).catch(() => []), touchPresence(me.id).catch(() => {})])
    return NextResponse.json({ unread, signedIn: true, ...popup, ringing: !!call || groups.some(g => g.ring) }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch { return NextResponse.json({ unread: 0, signedIn: true }) }
}
export const dynamic = 'force-dynamic'

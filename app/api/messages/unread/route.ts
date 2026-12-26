import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/session'
import { ensureMessages, popupPrefs, touchPresence, unreadTotal } from '@/lib/messages/server'

// The number on the Messages link in the header. Signed-out visitors get 0.
export async function GET() {
  const me = await currentUser().catch(() => null)
  if (!me) return NextResponse.json({ unread: 0, signedIn: false })
  try {
    await ensureMessages()
    const [unread, popup] = await Promise.all([unreadTotal(me.id), popupPrefs(me.id), touchPresence(me.id).catch(() => {})])
    return NextResponse.json({ unread, signedIn: true, ...popup }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch { return NextResponse.json({ unread: 0, signedIn: true }) }
}
export const dynamic = 'force-dynamic'

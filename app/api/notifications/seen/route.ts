import { NextResponse } from 'next/server'
import { markSeen } from '@/lib/notifications'
import { currentUser } from '@/lib/session'

// Opening the bell marks everything up to now as seen.
export async function POST() {
  const me = await currentUser()
  if (!me) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  try { await markSeen(me.id); return NextResponse.json({ ok: true }) }
  catch (error) { console.error('Mark seen failed', error); return NextResponse.json({ error: 'Something went wrong.' }, { status: 500 }) }
}

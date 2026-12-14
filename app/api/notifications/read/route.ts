import { NextResponse } from 'next/server'
import { readBody } from '@/lib/auth-route'
import { markRead } from '@/lib/notifications'
import { currentUser } from '@/lib/session'

// One notification opened from the bell or the notifications page. { id }
export async function POST(request: Request) {
  const me = await currentUser()
  if (!me) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const id = Number((await readBody(request)).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Pick a notification.' }, { status: 400 })
  try { await markRead(me.id, id); return NextResponse.json({ ok: true }) }
  catch (error) { console.error('Mark read failed', error); return NextResponse.json({ error: 'Something went wrong.' }, { status: 500 }) }
}

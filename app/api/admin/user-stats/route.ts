import { NextResponse } from 'next/server'
import { userActivity } from '@/lib/analytics'
import { currentUser, isAdmin } from '@/lib/session'

// One account's activity, for the user panel in the admin dashboard.
export async function GET(request: Request) {
  const me = await currentUser().catch(() => null)
  if (!me || !isAdmin(me.role)) return NextResponse.json({ error: 'Admins only.' }, { status: 403 })
  const id = Number(new URL(request.url).searchParams.get('id'))
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Pick an account.' }, { status: 400 })
  try { return NextResponse.json(await userActivity(id)) }
  catch (error) { console.error('User stats failed', error); return NextResponse.json({ error: 'The numbers could not be loaded.' }, { status: 500 }) }
}
export const dynamic = 'force-dynamic'

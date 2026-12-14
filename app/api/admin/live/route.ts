import { NextResponse } from 'next/server'
import { adminOverview } from '@/lib/analytics'
import { listOnline } from '@/lib/extras'
import { currentUser, isAdmin } from '@/lib/session'

// The admin dashboard's live data. The page asks again every 10 seconds while it is open and visible.
export async function GET(request: Request) {
  const me = await currentUser().catch(() => null)
  if (!me || !isAdmin(me.role)) return NextResponse.json({ error: 'Admins only.' }, { status: 403 })
  const asked = Number(new URL(request.url).searchParams.get('days'))
  const days = [1, 7, 30, 90, 365].includes(asked) ? asked : 7
  try {
    const [overview, online] = await Promise.all([adminOverview(days), listOnline().catch(() => ({ users: [], guests: 0 }))])
    return NextResponse.json({ ...overview, online })
  } catch (error) {
    console.error('Admin live data failed', error)
    return NextResponse.json({ error: 'The numbers could not be loaded.' }, { status: 500 })
  }
}
export const dynamic = 'force-dynamic'

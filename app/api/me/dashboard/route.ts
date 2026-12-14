import { NextResponse } from 'next/server'
import { topUsers, userActivity } from '@/lib/analytics'
import { currentUser } from '@/lib/session'

// Your own dashboard: what you did on the site, plus the community leaderboard (names, pictures and counts only).
export async function GET() {
  const me = await currentUser().catch(() => null)
  if (!me) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  try {
    const [mine, board] = await Promise.all([userActivity(me.id), topUsers(30, 100).catch(() => [])])
    const rank = board.findIndex(u => u.id === me.id)
    return NextResponse.json({
      ...mine,
      leaderboard: board.slice(0, 10).map(u => ({ id: u.id, name: u.name, avatarUrl: u.avatarUrl, actions: u.actions, favTool: u.favTool, you: u.id === me.id })),
      rank: rank === -1 ? null : rank + 1,
      ranked: board.length,
    })
  } catch (error) {
    console.error('My dashboard failed', error)
    return NextResponse.json({ error: 'Your numbers could not be loaded.' }, { status: 500 })
  }
}
export const dynamic = 'force-dynamic'

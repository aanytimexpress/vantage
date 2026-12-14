import { NextResponse } from 'next/server'
import { listOnline } from '@/lib/extras'
import { addVisit, totalVisits } from '@/lib/visits'
import { recordPageView } from '@/lib/analytics'
import { currentUser } from '@/lib/session'

// Public: the site's total visits (page views) and how many people are on it right now.
// POST counts one page view; GET only reads. Bots and link previews are not counted.
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|vercel/i
async function online() {
  try { const o = await listOnline(); return o.users.length + o.guests } catch { return 0 }
}
export async function POST(request: Request) {
  try {
    const ua = request.headers.get('user-agent') ?? ''
    const bot = BOT.test(ua)
    const total = bot ? await totalVisits() : await addVisit()
    // Daily numbers for the admin dashboard: which page, how many different visitors, and signed-in users' views.
    if (!bot) {
      const body = await request.json().catch(() => ({})) as { path?: string; visitorId?: string }
      const visitorId = typeof body.visitorId === 'string' && /^[a-z0-9-]{8,64}$/i.test(body.visitorId) ? body.visitorId : null
      const me = await currentUser().catch(() => null)
      await recordPageView(typeof body.path === 'string' ? body.path : '/', visitorId, me?.id ?? null).catch(error => console.error('Daily page view failed', error))
    }
    return NextResponse.json({ total, online: await online() })
  } catch (error) {
    console.error('Counting a visit failed', error)
    return NextResponse.json({ total: null, online: 0 })
  }
}
export async function GET() {
  try { return NextResponse.json({ total: await totalVisits(), online: await online() }) }
  catch { return NextResponse.json({ total: null, online: 0 }) }
}
export const dynamic = 'force-dynamic'

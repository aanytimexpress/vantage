import { NextResponse } from 'next/server'
import { listOnline } from '@/lib/extras'
import { addVisit, totalVisits } from '@/lib/visits'

// Public: the site's total visits (page views) and how many people are on it right now.
// POST counts one page view; GET only reads. Bots and link previews are not counted.
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|vercel/i
async function online() {
  try { const o = await listOnline(); return o.users.length + o.guests } catch { return 0 }
}
export async function POST(request: Request) {
  try {
    const ua = request.headers.get('user-agent') ?? ''
    const total = BOT.test(ua) ? await totalVisits() : await addVisit()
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

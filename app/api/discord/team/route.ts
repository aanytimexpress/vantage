import { NextResponse } from 'next/server'
import { DiscordError } from '@/lib/discord'
import { logActivity } from '@/lib/extras'
import { isFuture } from '@/lib/months'
import { runScan, savedScan } from '@/lib/scan'
import { currentUser } from '@/lib/session'
import { canSeeTeam, TEAM_ONLY } from '@/lib/team-access'

const validPeriod = (month: unknown, year: unknown): month is number => Number.isInteger(month) && (month as number) >= 0 && (month as number) <= 11 && Number.isInteger(year) && (year as number) >= 2020 && (year as number) <= 2100
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']

// The last saved scan for a month, so the page can show it without reading Discord again.
export async function GET(request: Request) {
  if (!(await canSeeTeam(await currentUser().catch(() => null)))) return NextResponse.json({ saved: null, error: TEAM_ONLY }, { status: 403 })
  const params = new URL(request.url).searchParams
  const month = Number(params.get('month'))
  const year = Number(params.get('year'))
  if (!validPeriod(month, year)) return NextResponse.json({ error: 'Pick a month and year.' }, { status: 400 })
  if (isFuture(month, year)) return NextResponse.json({ saved: null })
  try { return NextResponse.json({ saved: await savedScan(month, year) }) }
  catch (error) {
    console.error('Loading a saved scan failed', error)
    return NextResponse.json({ saved: null, error: 'Saved scans are unavailable right now.' })
  }
}

// One Discord read, every team member's reports for the month, then saved.
export async function POST(request: Request) {
  const me = await currentUser().catch(() => null)
  if (!(await canSeeTeam(me))) return NextResponse.json({ error: TEAM_ONLY }, { status: 403 })
  try {
    const body = await request.json().catch(() => ({})) as { month?: number; year?: number }
    if (!validPeriod(body.month, body.year)) return NextResponse.json({ error: 'Pick a month and year.' }, { status: 400 })
    if (isFuture(body.month, body.year as number)) return NextResponse.json({ error: `${MONTHS[body.month]} ${body.year} hasn’t started yet.` }, { status: 400 })
    const result = await runScan(body.month, body.year as number)
    await logActivity(me, 'Scanned Discord', `${MONTHS[body.month]} ${body.year}, ${result.inspected} messages`)
    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof DiscordError) return NextResponse.json({ error: error.message }, { status: error.status })
    return NextResponse.json({ error: 'Could not read Discord messages.' }, { status: 500 })
  }
}
export const dynamic = 'force-dynamic'
export const maxDuration = 60

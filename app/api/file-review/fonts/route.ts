import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/session'
import { canUse, getReviewSettings, lookupFonts } from '@/lib/file-review/server'

// Looks font families up on fonts.adobe.com (remembered in the database).
export async function POST(request: Request) {
  const me = await currentUser().catch(() => null)
  if (!(await canUse(me, await getReviewSettings()))) return NextResponse.json({ error: 'Not available.' }, { status: 403 })
  const body = await request.json().catch(() => ({})) as { families?: unknown }
  const families = Array.isArray(body.families) ? body.families.filter((f): f is string => typeof f === 'string') : []
  try { return NextResponse.json({ fonts: await lookupFonts(families) }) }
  catch (error) { console.error('Font lookup failed', error); return NextResponse.json({ fonts: [] }) }
}
export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextResponse } from 'next/server'
import { homeStats } from '@/lib/home-stats'

// Public: the home page's live numbers (aggregates only, no personal data).
export async function GET() {
  return NextResponse.json(await homeStats(), { headers: { 'Cache-Control': 'no-store' } })
}
export const dynamic = 'force-dynamic'

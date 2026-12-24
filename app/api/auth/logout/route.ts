import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { endSession } from '@/lib/session'
import { STUDIO_PASS_COOKIE } from '@/lib/studio'

export async function POST() {
  await endSession()
  const jar = await cookies()
  jar.delete(STUDIO_PASS_COOKIE) // signing out of the site also locks the Template Studio
  return NextResponse.json({ ok: true })
}
export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { redeemHandoff } from '@/lib/app-handoff'
import { startSession } from '@/lib/session'
import { findUserById } from '@/lib/users'

// Opened inside the BAPPI Android app with the one-time code from app-return and the app's own secret.
// Signs the app in and goes on to the page the person wanted.
export async function GET(request: Request) {
  const here = new URL(request.url)
  const back = (error: string) => NextResponse.redirect(`${here.origin}/login?error=${error}`, 303)
  const done = await redeemHandoff(here.searchParams.get('code') ?? '', here.searchParams.get('v') ?? '').catch(() => null)
  if (!done) return back('expired')
  const user = await findUserById(done.userId)
  if (!user) return back('failed')
  if (user.status !== 'active') return back('blocked')
  await startSession(user)
  return NextResponse.redirect(`${here.origin}${done.next}`, 303)
}
export const dynamic = 'force-dynamic'

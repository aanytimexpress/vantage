import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/session'
import { dropSub, publicKey, saveSub } from '@/lib/push'

// Browser push: the public key to subscribe with, and saving or removing this browser's subscription.
export async function GET() {
  try { return NextResponse.json({ key: await publicKey() }, { headers: { 'Cache-Control': 'private, no-store' } }) }
  catch { return NextResponse.json({ error: 'Notifications are not available right now.' }, { status: 503 }) }
}
export async function POST(req: Request) {
  const me = await currentUser().catch(() => null)
  try {
    const body = await req.json().catch(() => ({}))
    if (body.action === 'remove') await dropSub(body.endpoint)
    else await saveSub(me?.id ?? null, body)
    return NextResponse.json({ ok: true })
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : 'That did not work.' }, { status: 400 }) }
}
export const dynamic = 'force-dynamic'

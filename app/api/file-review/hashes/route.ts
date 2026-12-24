import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/session'
import { canUse, getReviewSettings, listHashes, saveHashes } from '@/lib/file-review/server'

// Thumbnail fingerprints of earlier reviews, to spot templates that look almost the same.
export async function GET() {
  const me = await currentUser().catch(() => null)
  if (!(await canUse(me, await getReviewSettings()))) return NextResponse.json({ error: 'Not available.' }, { status: 403 })
  try { return NextResponse.json({ hashes: await listHashes() }) } catch { return NextResponse.json({ hashes: [] }) }
}
export async function POST(request: Request) {
  const me = await currentUser().catch(() => null)
  if (!me || !(await canUse(me, await getReviewSettings()))) return NextResponse.json({ error: 'Not available.' }, { status: 403 })
  const body = await request.json().catch(() => ({})) as { items?: { key: string; hash: string }[] }
  try { await saveHashes(Array.isArray(body.items) ? body.items : [], me.id); return NextResponse.json({ ok: true }) }
  catch (error) { console.error('Saving hashes failed', error); return NextResponse.json({ ok: false }) }
}
export const dynamic = 'force-dynamic'

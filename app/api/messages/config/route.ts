import { NextResponse } from 'next/server'
import { poke } from '@/lib/messages/live'
import { checkR2, r2Ready, R2_MAX } from '@/lib/messages/r2'
import { MAX_FILE } from '@/lib/messages/server'

// How big a file can be right now: up to 2 GB with Cloudflare R2 set up and working, otherwise 25 MB.
// ?check also says whether the R2 keys work and the bucket's CORS lets this site upload (yes or no only).
export async function GET(request: Request) {
  const url = new URL(request.url)
  const check = r2Ready() ? await checkR2(url.origin) : null
  const r2 = !!check?.keys && !!check?.cors
  return NextResponse.json({ r2, maxFile: r2 ? R2_MAX : MAX_FILE, check: url.searchParams.has('check') ? { ...check, live: await poke([0], { k: 'call' }) } : undefined }, { headers: { 'Cache-Control': 'no-store' } })
}
export const dynamic = 'force-dynamic'

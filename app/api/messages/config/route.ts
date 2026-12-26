import { NextResponse } from 'next/server'
import { r2Ready, R2_MAX } from '@/lib/messages/r2'
import { MAX_FILE } from '@/lib/messages/server'

// How big a file can be right now: up to 2 GB with Cloudflare R2 set up, otherwise 25 MB.
export async function GET() {
  const r2 = r2Ready()
  return NextResponse.json({ r2, maxFile: r2 ? R2_MAX : MAX_FILE })
}
export const dynamic = 'force-dynamic'

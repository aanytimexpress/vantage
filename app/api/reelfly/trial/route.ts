import { cors, json, PRICE, touchInstall, validIid } from '@/lib/reelfly'
export const dynamic = 'force-dynamic'
export async function OPTIONS() { return new Response(null, { headers: cors }) }
// The extension reports its install ID, version and when its 15-minute free trial started.
// We keep the earliest start, so reinstalling ReelFly in the same Chrome profile doesn't give a new trial.
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { iid?: unknown; trialStartedAt?: unknown; version?: unknown }
  if (!validIid(body.iid)) return json({ error: 'Bad request.' }, 400)
  const version = typeof body.version === 'string' ? body.version.slice(0, 20) : ''
  try {
    const trialStartedAt = await touchInstall(body.iid, typeof body.trialStartedAt === 'number' ? body.trialStartedAt : null, version)
    return json({ trialStartedAt, price: PRICE })
  } catch (e) { console.error('reelfly trial failed', e); return json({ price: PRICE }, 200) }
}

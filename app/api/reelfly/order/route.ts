import { json, cors, verifyOrder } from '@/lib/reelfly'
export const dynamic = 'force-dynamic'
export async function OPTIONS() { return new Response(null, { headers: cors }) }
// The "thank you" page asks here until the payment is confirmed.
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('id') || ''
  if (!/^RF-[A-Z0-9-]{6,40}$/.test(id)) return json({ error: 'Unknown order.' }, 400)
  try {
    const o = await verifyOrder(id)
    if (!o) return json({ error: 'Unknown order.' }, 404)
    return json({ order: o.id, status: o.status, amount: Number(o.amount), method: o.method })
  } catch (e) { console.error('reelfly order check failed', e); return json({ error: 'Could not check the payment.' }, 500) }
}

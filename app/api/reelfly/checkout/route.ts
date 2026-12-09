import { cleanEmail, createOrder, json, cors, validIid } from '@/lib/reelfly'
export const dynamic = 'force-dynamic'
export async function OPTIONS() { return new Response(null, { headers: cors }) }
// Starts a payment: makes an order for this ReelFly install and a BDGate checkout, then the page sends the buyer there.
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { iid?: unknown; email?: unknown; agree?: unknown }
  if (process.env.REELFLY_BDGATE_CHECKOUT !== 'on') return json({ error: 'Please pay with the QR / Send Money option.' }, 403)
  if (!validIid(body.iid)) return json({ error: 'Open this page from the ReelFly extension (⭐ Go Premium).' }, 400)
  if (body.agree !== true) return json({ error: 'Please accept the terms first.' }, 400)
  try {
    const { id, url } = await createOrder(body.iid, cleanEmail(body.email))
    return json({ order: id, payment_url: url })
  } catch (e) {
    console.error('reelfly checkout failed', e)
    return json({ error: 'The payment page could not be opened right now. Please try again in a minute.' }, 502)
  }
}

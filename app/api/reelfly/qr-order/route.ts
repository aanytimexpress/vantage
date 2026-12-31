import { cleanEmail, cleanTrx, createQrOrder, json, cors, validIid } from '@/lib/reelfly'
import { allow, clientIp } from '@/lib/rate-limit'
export const dynamic = 'force-dynamic'
export async function OPTIONS() { return new Response(null, { headers: cors }) }
// Send Money / Bangla QR: the buyer paid from any bank or MFS app and tells us the Transaction ID.
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { iid?: unknown; email?: unknown; agree?: unknown; trx?: unknown; payer?: unknown; name?: unknown }
  if (!validIid(body.iid)) return json({ error: 'Open this page from the ReelFly extension (⭐ Go Premium).' }, 400)
  if (body.agree !== true) return json({ error: 'Please accept the terms first.' }, 400)
  const trx = cleanTrx(body.trx)
  if (!trx) return json({ error: 'Enter the Transaction ID from your payment message (letters and numbers).' }, 400)
  const payer = typeof body.payer === 'string' ? body.payer.replace(/[^0-9+]/g, '').slice(0, 15) : ''
  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ').slice(0, 80) : ''
  const email = cleanEmail(body.email)
  if (name.length < 2) return json({ error: 'Enter your name.' }, 400)
  if (!/^\+?[0-9]{10,15}$/.test(payer)) return json({ error: 'Enter your phone number (e.g. 017XXXXXXXX).' }, 400)
  if (!email) return json({ error: 'Enter a valid email address.' }, 400)
  if (!(await allow(`reelfly-qr:${clientIp(request)}`, 10, 3600))) return json({ error: 'Too many tries. Please wait an hour and try again.' }, 429)
  try {
    const r = await createQrOrder(body.iid, email, trx, payer, name)
    return json({ order: r.id, paid: !!r.paid })
  } catch (e) {
    const msg = (e as Error).message
    if (/already used/.test(msg)) return json({ error: msg }, 409)
    console.error('reelfly qr order failed', e)
    return json({ error: 'Could not save your payment. Please try again.' }, 500)
  }
}

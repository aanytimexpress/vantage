import { cleanEmail, cleanTrx, json, cors, restoreByEmail, restoreByTrx, validIid } from '@/lib/reelfly'
export const dynamic = 'force-dynamic'
export async function OPTIONS() { return new Response(null, { headers: cors }) }
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { iid?: unknown; email?: unknown; trx?: unknown }
  const raw = typeof body.trx === 'string' ? body.trx : typeof body.email === 'string' ? body.email : ''
  const email = raw.includes('@') ? cleanEmail(raw) : ''
  const trx = email ? '' : cleanTrx(raw)
  if (!validIid(body.iid) || (!email && !trx)) return json({ error: 'Enter the Transaction ID of your payment (or the email you gave).' }, 400)
  try {
    const r = trx ? await restoreByTrx(trx, body.iid) : await restoreByEmail(email, body.iid)
    return r.ok ? json({ premium: true, token: r.token }) : json({ error: r.reason }, 404)
  } catch (e) { console.error('reelfly restore failed', e); return json({ error: 'Try again later.' }, 500) }
}

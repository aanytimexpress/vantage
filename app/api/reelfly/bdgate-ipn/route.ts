import { getOrder, logEvent, signatureOk, SITE, verifyOrder } from '@/lib/reelfly'
export const dynamic = 'force-dynamic'

// BDGate comes back here after a payment: the buyer's browser (GET redirect) and/or BDGate's server (POST).
// Nothing here is trusted on its own — the order is confirmed with BDGate's API or a valid signature.
type Bag = Record<string, unknown>
function fields(url: URL, raw: string): Bag {
  const out: Bag = Object.fromEntries(url.searchParams)
  if (raw) {
    try { Object.assign(out, JSON.parse(raw)) } catch { try { Object.assign(out, Object.fromEntries(new URLSearchParams(raw))) } catch {} }
  }
  const meta = typeof out.metadata === 'string' ? (() => { try { return JSON.parse(out.metadata as string) } catch { return null } })() : out.metadata
  if (meta && typeof meta === 'object') out._meta = meta
  return out
}
const orderIdOf = (b: Bag) => {
  const meta = (b._meta ?? {}) as Bag
  for (const v of [b.order, meta.order_id, b.order_id, b.reference, b.ref]) if (typeof v === 'string' && /^RF-/.test(v)) return v
  return ''
}
const refOf = (b: Bag) => {
  for (const k of ['payment_id', 'paymentId', 'transaction_id', 'trx_id', 'trxid', 'txn_id', 'tran_id', 'invoice_id']) {
    const v = b[k]; if (typeof v === 'string' || typeof v === 'number') return String(v)
  }
  return ''
}

async function handle(request: Request) {
  const url = new URL(request.url)
  const raw = request.method === 'POST' ? await request.text().catch(() => '') : ''
  const b = fields(url, raw)
  const id = orderIdOf(b)
  const signature = request.headers.get('x-bdgate-signature')
  await logEvent(id || null, `callback_${request.method.toLowerCase()}`, { query: Object.fromEntries(url.searchParams), body: raw.slice(0, 4000), signed: !!signature })
  if (!id || !(await getOrder(id))) return { id: '', ok: false }
  const signedPaid = signatureOk(raw, signature) && /completed|confirmed|paid/i.test(String(b.event ?? b.status ?? ''))
  const o = await verifyOrder(id, { ref: refOf(b), trusted: signedPaid, force: true })
  return { id, ok: o?.status === 'paid' }
}

export async function GET(request: Request) {
  const { id } = await handle(request).catch((e) => { console.error('reelfly callback failed', e); return { id: '', ok: false } })
  return Response.redirect(id ? `${SITE}/reelfly/premium/done?order=${id}` : `${SITE}/reelfly/premium`, 303)
}

export async function POST(request: Request) {
  const r = await handle(request).catch((e) => { console.error('reelfly callback failed', e); return { id: '', ok: false } })
  return Response.json({ ok: true, order: r.id || null, paid: r.ok })
}

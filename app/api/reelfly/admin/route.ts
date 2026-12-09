import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/session'
import { sql } from '@/lib/db'
import { ensureTables, getOrder, grantPremium, logEvent, markPaid, PRICE, TRIAL_MINUTES, validIid, verifyOrder } from '@/lib/reelfly'
export const dynamic = 'force-dynamic'

const forbidden = () => NextResponse.json({ error: 'Only the super admin can manage ReelFly Premium.' }, { status: 403 })
async function admin() {
  const me = await currentUser()
  return me && me.role === 'super_admin' ? me : null
}

export async function GET(request: Request) {
  if (!await admin()) return forbidden()
  await ensureTables()
  const q = sql()
  if (new URL(request.url).searchParams.get('summary')) {
    const [row] = await q`SELECT count(*) FILTER (WHERE status = 'pending' AND method = 'bangla_qr' AND iid NOT LIKE 'test-%') AS pending FROM reelfly_orders`
    return NextResponse.json({ pending: Number(row?.pending ?? 0) })
  }
  const orders = await q`SELECT o.*, (SELECT count(*) FROM reelfly_licenses l WHERE l.order_id = o.id AND l.revoked = false) AS devices FROM reelfly_orders o ORDER BY created_at DESC LIMIT 500`
  const licenses = await q`SELECT l.iid, l.order_id, l.created_at, l.revoked, l.label, i.last_seen, i.version FROM reelfly_licenses l LEFT JOIN reelfly_installs i ON i.iid = l.iid ORDER BY l.created_at DESC LIMIT 1000`
  const installs = await q`SELECT i.*, EXISTS (SELECT 1 FROM reelfly_licenses l WHERE l.iid = i.iid AND l.revoked = false) AS premium FROM reelfly_installs i ORDER BY i.last_seen DESC LIMIT 500`
  const events = await q`SELECT * FROM reelfly_events ORDER BY id DESC LIMIT 120`
  const [stats] = await q`SELECT
      count(*) FILTER (WHERE status = 'paid') AS paid,
      coalesce(sum(amount) FILTER (WHERE status = 'paid'), 0) AS revenue,
      coalesce(sum(amount) FILTER (WHERE status = 'paid' AND paid_at > now() - interval '30 days'), 0) AS revenue30,
      count(*) FILTER (WHERE status = 'paid' AND paid_at > now() - interval '1 day') AS today,
      count(*) AS total FROM reelfly_orders WHERE iid NOT LIKE 'test-%'`
  const [ist] = await q`SELECT count(*) AS installs,
      count(*) FILTER (WHERE last_seen > now() - interval '7 days') AS active7,
      count(*) FILTER (WHERE trial_started_at IS NOT NULL) AS trials,
      count(*) FILTER (WHERE trial_started_at > now() - make_interval(mins => ${TRIAL_MINUTES})) AS trialing
    FROM reelfly_installs`
  const [lic] = await q`SELECT count(*) FILTER (WHERE revoked = false) AS devices FROM reelfly_licenses`
  return NextResponse.json({ orders, licenses, installs, events, stats: { ...stats, ...ist, devices: lic?.devices ?? 0 }, price: PRICE, trialMinutes: TRIAL_MINUTES })
}

// approve / reject / revoke / restore an order, keep a private note, remove one device, or give Premium by hand.
export async function POST(request: Request) {
  const me = await admin()
  if (!me) return forbidden()
  const body = await request.json().catch(() => ({})) as { action?: string; id?: string; note?: string; iid?: string; name?: string; email?: string; phone?: string; amount?: number; trx?: string }
  const { action } = body
  await ensureTables()

  if (action === 'grant') {
    const iid = (body.iid || '').trim()
    if (!validIid(iid)) return NextResponse.json({ error: 'Paste the buyer’s ReelFly install ID (16–64 letters, numbers and dashes).' }, { status: 400 })
    const id = await grantPremium(iid, me.email, {
      name: body.name?.trim().slice(0, 80), email: body.email?.trim().toLowerCase().slice(0, 120), phone: body.phone?.replace(/[^0-9+]/g, '').slice(0, 15),
      amount: Math.max(0, Number(body.amount) || 0), trx: body.trx?.trim().toUpperCase().slice(0, 32),
    })
    return NextResponse.json({ order: await getOrder(id) })
  }
  if (action === 'remove_device') {
    const iid = body.iid || ''
    await sql()`UPDATE reelfly_licenses SET revoked = true WHERE iid = ${iid}`
    await logEvent(body.id || null, 'device_removed', { iid, by: me.email })
    return NextResponse.json({ ok: true })
  }

  const o = body.id ? await getOrder(body.id) : null
  if (!o) return NextResponse.json({ error: 'Order not found.' }, { status: 404 })
  if (action === 'approve' || action === 'restore') await markPaid(o, `${action === 'restore' ? 'restored' : 'approved'} by ${me.email}`)
  else if (action === 'recheck') await verifyOrder(o.id, { force: true })
  else if (action === 'note') await sql()`UPDATE reelfly_orders SET admin_note = ${(body.note || '').slice(0, 1000) || null} WHERE id = ${o.id}`
  else if (action === 'reject') {
    await sql()`UPDATE reelfly_orders SET status = 'failed', note = ${'rejected by ' + me.email} WHERE id = ${o.id} AND status = 'pending'`
    await logEvent(o.id, 'rejected', { by: me.email })
  } else if (action === 'revoke') {
    await sql()`UPDATE reelfly_licenses SET revoked = true WHERE order_id = ${o.id}`
    await sql()`UPDATE reelfly_orders SET status = 'failed', note = ${'revoked by ' + me.email} WHERE id = ${o.id}`
    await logEvent(o.id, 'revoked', { by: me.email })
  } else return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
  return NextResponse.json({ order: await getOrder(o.id) })
}

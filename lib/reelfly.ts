// ReelFly (Chrome extension) premium: orders paid through BDGate, and signed licenses the extension checks.
import { createHmac, createPrivateKey, randomBytes, randomInt, sign as cryptoSign, timingSafeEqual } from 'node:crypto'
import nodemailer from 'nodemailer'
import { sql } from './db'

export const SITE = 'https://bappi.online'
export const PRICE = Number(process.env.REELFLY_PRICE_BDT || 50)
export const TRIAL_MINUTES = 15
export const MAX_DEVICES = 3
export const FEATURES = [
  'Clean window — just the video, no bar or black edges',
  'Scroll on the player to switch videos',
  'TikTok support',
  'Every future premium feature, free',
]
const BDGATE = 'https://api.bdgate.net/api'

export type Order = {
  id: string; iid: string; email: string | null; amount: string; status: 'pending' | 'paid' | 'failed'
  bdgate_slug: string | null; payment_url: string | null; payment_ref: string | null
  created_at: string; paid_at: string | null; checked_at: string | null; note: string | null
  method: 'bdgate' | 'bangla_qr' | 'manual'; payer: string | null; buyer_name: string | null; admin_note?: string | null
}

let ready: Promise<void> | null = null
export function ensureTables() {
  ready ??= (async () => {
    const q = sql()
    await q`CREATE TABLE IF NOT EXISTS reelfly_orders (
      id text PRIMARY KEY, iid text NOT NULL, email text, amount numeric NOT NULL, status text NOT NULL DEFAULT 'pending',
      bdgate_slug text, payment_url text, payment_ref text, created_at timestamptz NOT NULL DEFAULT now(),
      paid_at timestamptz, checked_at timestamptz, note text)`
    await q`CREATE TABLE IF NOT EXISTS reelfly_licenses (
      iid text PRIMARY KEY, order_id text NOT NULL, email text, created_at timestamptz NOT NULL DEFAULT now(), revoked boolean NOT NULL DEFAULT false)`
    await q`CREATE TABLE IF NOT EXISTS reelfly_events (
      id serial PRIMARY KEY, order_id text, kind text NOT NULL, data text, created_at timestamptz NOT NULL DEFAULT now())`
    await q`ALTER TABLE reelfly_orders ADD COLUMN IF NOT EXISTS method text NOT NULL DEFAULT 'bdgate'`
    await q`ALTER TABLE reelfly_orders ADD COLUMN IF NOT EXISTS payer text`
    await q`ALTER TABLE reelfly_orders ADD COLUMN IF NOT EXISTS buyer_name text`
    await q`ALTER TABLE reelfly_orders ADD COLUMN IF NOT EXISTS admin_note text`
    await q`ALTER TABLE reelfly_licenses ADD COLUMN IF NOT EXISTS label text`
    await q`CREATE TABLE IF NOT EXISTS reelfly_restore_codes (
      id serial PRIMARY KEY, email text NOT NULL, iid text NOT NULL, code_hash text NOT NULL, attempts int NOT NULL DEFAULT 0,
      expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`
    await q`CREATE TABLE IF NOT EXISTS reelfly_installs (
      iid text PRIMARY KEY, first_seen timestamptz NOT NULL DEFAULT now(), last_seen timestamptz NOT NULL DEFAULT now(),
      trial_started_at timestamptz, version text, pings integer NOT NULL DEFAULT 1)`
  })().catch((e) => { ready = null; throw e })
  return ready
}

export const validIid = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{16,64}$/i.test(v)
export const cleanEmail = (v: unknown) => {
  const s = typeof v === 'string' ? v.trim().toLowerCase().slice(0, 120) : ''
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : ''
}

export const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }
export const json = (data: unknown, status = 200) => Response.json(data, { status, headers: cors })

export async function logEvent(orderId: string | null, kind: string, data: unknown) {
  try { await ensureTables(); await sql()`INSERT INTO reelfly_events (order_id, kind, data) VALUES (${orderId}, ${kind}, ${JSON.stringify(data).slice(0, 8000)})` }
  catch (e) { console.error('reelfly event log failed', e) }
}

async function notify(text: string, emailSubject?: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.REELFLY_TELEGRAM_CHAT_ID
  if (token && chat) {
    try { await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text }) }) } catch {}
  }
  // Email the owner too (the site's Gmail sender), so a payment never waits unnoticed.
  const user = process.env.GMAIL_USER, pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '')
  const to = process.env.REELFLY_ADMIN_EMAIL || 'aanytime.xpress@gmail.com'
  if (emailSubject && user && pass) {
    try {
      await nodemailer.createTransport({ service: 'gmail', auth: { user, pass } }).sendMail({
        from: `ReelFly <${user}>`, to, subject: emailSubject,
        text: `${text}\n\nOpen ${SITE}/admin/reelfly to approve or check it.`,
      })
    } catch (e) { console.error('reelfly notify email failed', e) }
  }
}

export async function getOrder(id: string) {
  await ensureTables()
  const rows = await sql()`SELECT * FROM reelfly_orders WHERE id = ${id}` as Order[]
  return rows[0] ?? null
}

// ---------- create an order and a BDGate checkout for it
export async function createOrder(iid: string, email: string) {
  const key = process.env.BDGATE_API_KEY
  if (!key) throw new Error('BDGATE_API_KEY is not set')
  await ensureTables()
  const id = 'RF-' + Date.now().toString(36).toUpperCase() + '-' + randomBytes(3).toString('hex').toUpperCase()
  const back = `${SITE}/api/reelfly/bdgate-ipn?order=${id}`
  const res = await fetch(`${BDGATE}/v1/checkout`, {
    method: 'POST',
    headers: { 'X-API-Key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: PRICE, currency: 'BDT', order_id: id, customer_name: 'ReelFly user',
      ...(email ? { customer_email: email } : {}),
      description: 'ReelFly Premium (lifetime)',
      callback_url: back, success_url: back, webhook_url: back,
      fail_url: `${SITE}/reelfly/premium?iid=${iid}&failed=1`, cancel_url: `${SITE}/reelfly/premium?iid=${iid}`,
      metadata: { order_id: id },
    }),
  })
  const data = await res.json().catch(() => ({})) as { payment_url?: string; checkout_url?: string; slug?: string; message?: string; error?: string }
  const url = data.payment_url || data.checkout_url
  if (!res.ok || !url) { await logEvent(id, 'checkout_failed', { status: res.status, data }); throw new Error(data.message || data.error || 'BDGate did not create the payment.') }
  const slug = data.slug || url.split('/p/')[1]?.split(/[?#]/)[0] || null
  await sql()`INSERT INTO reelfly_orders (id, iid, email, amount, bdgate_slug, payment_url) VALUES (${id}, ${iid}, ${email || null}, ${PRICE}, ${slug}, ${url})`
  return { id, url }
}

// ---------- Send Money / Bangla QR to bKash: the buyer sends the Transaction ID
export const cleanTrx = (v: unknown) => {
  const s = typeof v === 'string' ? v.trim().toUpperCase().replace(/\s+/g, '') : ''
  return /^[A-Z0-9-]{6,32}$/.test(s) ? s : ''
}
export const MERCHANT_NUMBER = '01601688855'
export const AUTO_VERIFY = process.env.REELFLY_AUTO_VERIFY === 'on'
export async function createQrOrder(iid: string, email: string, trx: string, payer: string, name = '') {
  await ensureTables()
  const dup = await sql()`SELECT id, iid, status FROM reelfly_orders WHERE method = 'bangla_qr' AND payment_ref = ${trx} LIMIT 1` as { id: string; iid: string; status: string }[]
  if (dup[0]) {
    if (dup[0].iid === iid) return { id: dup[0].id, existing: true, paid: dup[0].status === 'paid' }
    throw new Error('This Transaction ID was already used.')
  }
  const id = 'RF-' + Date.now().toString(36).toUpperCase() + '-' + randomBytes(3).toString('hex').toUpperCase()
  await sql()`INSERT INTO reelfly_orders (id, iid, email, amount, method, payment_ref, payer, buyer_name) VALUES (${id}, ${iid}, ${email || null}, ${PRICE}, 'bangla_qr', ${trx}, ${payer || null}, ${name || null})`
  await logEvent(id, 'qr_submitted', { trx, payer, email, name })
  const o = await getOrder(id)
  // automatic matching through BDGate is optional (REELFLY_AUTO_VERIFY=on); by default the owner approves by hand
  const paid = o && AUTO_VERIFY ? await autoVerifyQr(o) : false
  if (!paid) await notify(`🧾 ReelFly payment to approve: ৳${PRICE} — TrxID ${trx} — ${name || '?'} — ${payer || '?'} — ${email || '?'} (order ${id})`, `ReelFly: check payment ৳${PRICE} (TrxID ${trx})`)
  return { id, existing: false, paid }
}

// Automatic check: BDGate's Android SMS Relay forwards the bKash "You have received Tk ..." SMS of the merchant
// number to BDGate; BDGate's verify-sms matches the Transaction ID (and amount) against those messages.
// BDGate only answers requests coming from a domain authorised in the merchant's BDGate account (bappi.online).
export async function autoVerifyQr(o: Order) {
  const key = process.env.BDGATE_API_KEY
  if (!key || o.status === 'paid' || !o.payment_ref) return o.status === 'paid'
  try {
    let slug = o.bdgate_slug
    if (!slug) {
      const back = `${SITE}/api/reelfly/bdgate-ipn?order=${o.id}`
      const res = await fetch(`${BDGATE}/v1/checkout`, {
        method: 'POST', headers: { 'X-API-Key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: Number(o.amount), currency: 'BDT', order_id: o.id, customer_name: 'ReelFly user', description: 'ReelFly Premium (lifetime)', callback_url: back, success_url: back, metadata: { order_id: o.id } }),
      })
      const d = await res.json().catch(() => ({})) as { payment_url?: string; slug?: string }
      slug = d.slug || d.payment_url?.split('/p/')[1]?.split(/[?#]/)[0] || null
      if (!slug) { await logEvent(o.id, 'auto_link_failed', { status: res.status, d }); return false }
      await sql()`UPDATE reelfly_orders SET bdgate_slug = ${slug}, payment_url = ${d.payment_url ?? null} WHERE id = ${o.id}`
    }
    const info = await fetch(`${BDGATE}/public/payment-links/${encodeURIComponent(slug)}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => ({})) as { gateways?: { name: string; keys_config?: { number?: string } }[] }
    const gws = info.gateways ?? []
    const gw = gws.find((g) => g.keys_config?.number === MERCHANT_NUMBER) ?? gws.find((g) => /bkash/i.test(g.name)) ?? gws[0]
    const phone = (o.payer || '').replace(/[^0-9+]/g, '')
    const r = await fetch(`${BDGATE}/public/payments/verify-sms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: SITE, Referer: `${SITE}/reelfly/premium` },
      body: JSON.stringify({ slug, transaction_id: o.payment_ref, phone_number: /^\+?[0-9]{6,15}$/.test(phone) ? phone : MERCHANT_NUMBER, gateway: gw?.name ?? 'bKash Personal', customer_name: 'ReelFly user', customer_email: o.email ?? '', customer_phone: phone || MERCHANT_NUMBER, amount: Number(o.amount) }),
    })
    const d = await r.json().catch(() => ({})) as { success?: boolean; message?: string }
    await sql()`UPDATE reelfly_orders SET checked_at = now() WHERE id = ${o.id}`
    if (r.ok && d.success) { await markPaid(o, 'verified automatically (bKash SMS)'); return true }
    await logEvent(o.id, 'auto_verify_no', { status: r.status, message: d.message })
  } catch (e) { await logEvent(o.id, 'auto_verify_error', { error: String(e) }) }
  return false
}

// ---------- confirm a payment with BDGate (never trust the browser)
const PAID = /^(paid|complete|completed|success|successful|confirmed|approved)$/i
const amountOk = (o: Order, v: unknown) => v === undefined || v === null || Number(v) + 0.001 >= Math.floor(Number(o.amount))

async function checkWithBDGate(o: Order, ref: string) {
  const key = process.env.BDGATE_API_KEY
  if (!key) return false
  // 1) the payment record, when BDGate told us its id
  for (const id of [ref, o.payment_ref].filter(Boolean) as string[]) {
    try {
      const r = await fetch(`${BDGATE}/v1/payments/${encodeURIComponent(id)}`, { headers: { 'X-API-Key': key }, cache: 'no-store' })
      if (r.ok) {
        const d = await r.json() as Record<string, unknown>
        const p = (d.payment ?? d.data ?? d) as Record<string, unknown>
        const meta = typeof p.metadata === 'string' ? (() => { try { return JSON.parse(p.metadata as string) } catch { return {} } })() : (p.metadata ?? {})
        // Every checkout we create carries our order id, so a payment must name this very order: a paid payment of
        // someone else (or one with no order id) can't unlock this one.
        const forUs = (meta as Record<string, unknown>)?.order_id === o.id || p.order_id === o.id
        const usedElsewhere = (await sql()`SELECT 1 FROM reelfly_orders WHERE payment_ref = ${id} AND id <> ${o.id} AND status = 'paid' LIMIT 1`).length > 0
        if (forUs && !usedElsewhere && PAID.test(String(p.status ?? '')) && amountOk(o, p.amount)) return true
      }
    } catch {}
  }
  // 2) the hosted payment link we created for this order
  if (o.bdgate_slug) {
    try {
      const r = await fetch(`${BDGATE}/public/payment-links/${encodeURIComponent(o.bdgate_slug)}`, { cache: 'no-store' })
      if (r.ok) {
        const d = await r.json() as { link?: Record<string, unknown>; payment?: Record<string, unknown>; payments?: Record<string, unknown>[] }
        if (d.link && PAID.test(String(d.link.status ?? ''))) return true
        const list = [d.payment, ...(d.payments ?? [])].filter(Boolean) as Record<string, unknown>[]
        if (list.some((p) => PAID.test(String(p.status ?? '')) && amountOk(o, p.amount))) return true
      }
    } catch {}
  }
  return false
}

// A signed server-to-server webhook (X-BDGate-Signature: sha256=HMAC(raw body)).
export function signatureOk(raw: string, signature: string | null) {
  if (!signature) return false
  const secrets = [process.env.BDGATE_WEBHOOK_SECRET, process.env.BDGATE_API_KEY].filter(Boolean) as string[]
  return secrets.some((s) => {
    const expected = Buffer.from('sha256=' + createHmac('sha256', s).update(raw).digest('hex'))
    const given = Buffer.from(signature.startsWith('sha256=') ? signature : 'sha256=' + signature)
    return expected.length === given.length && timingSafeEqual(expected, given)
  })
}

export async function verifyOrder(id: string, opts: { ref?: string; trusted?: boolean; force?: boolean } = {}) {
  const o = await getOrder(id)
  if (!o) return null
  if (o.status === 'paid') return o
  if (opts.ref && opts.ref !== o.payment_ref) await sql()`UPDATE reelfly_orders SET payment_ref = ${opts.ref} WHERE id = ${id}`
  if (o.method === 'bangla_qr') {
    // the SMS can arrive a little after the buyer submits: try again now and then for 30 minutes, then wait for the owner
    const age = Date.now() - new Date(o.created_at).getTime()
    const since = o.checked_at ? Date.now() - new Date(o.checked_at).getTime() : Infinity
    if (AUTO_VERIFY && (opts.force || age < 30 * 60 * 1000) && since > 10000) return (await autoVerifyQr(o)) ? { ...o, status: 'paid' as const } : o
    return o
  }
  // don't hammer BDGate: at most one check every 4 seconds per order (unless BDGate itself just called us)
  if (!opts.trusted && !opts.force && o.checked_at && Date.now() - new Date(o.checked_at).getTime() < 4000) return o
  await sql()`UPDATE reelfly_orders SET checked_at = now() WHERE id = ${id}`
  const ok = opts.trusted || await checkWithBDGate(o, opts.ref || '')
  return ok ? markPaid(o, opts.trusted ? 'signed webhook' : 'verified with BDGate') : o
}

export async function markPaid(o: Order, note: string) {
  await sql()`UPDATE reelfly_orders SET status = 'paid', paid_at = now(), note = ${note} WHERE id = ${o.id} AND status <> 'paid'`
  await sql()`INSERT INTO reelfly_licenses (iid, order_id, email) VALUES (${o.iid}, ${o.id}, ${o.email}) ON CONFLICT (iid) DO UPDATE SET order_id = EXCLUDED.order_id, revoked = false`
  await logEvent(o.id, 'paid', { note })
  await notify(`⭐ ReelFly Premium sold: ৳${o.amount} — order ${o.id}${o.email ? ' — ' + o.email : ''} (${note})`)
  return { ...o, status: 'paid' as const }
}

// ---------- licenses
function privateKey() {
  const raw = process.env.REELFLY_LICENSE_KEY
  if (!raw) throw new Error('REELFLY_LICENSE_KEY is not set')
  return createPrivateKey({ key: JSON.parse(raw), format: 'jwk' })
}
export function signLicense(iid: string, orderId: string) {
  const payload = Buffer.from(JSON.stringify({ iid, plan: 'lifetime', order: orderId, iat: Date.now() })).toString('base64url')
  const sig = cryptoSign('sha256', Buffer.from(payload), { key: privateKey(), dsaEncoding: 'ieee-p1363' }).toString('base64url')
  return `${payload}.${sig}`
}

export async function licenseFor(iid: string) {
  await ensureTables()
  const rows = await sql()`SELECT order_id FROM reelfly_licenses WHERE iid = ${iid} AND revoked = false` as { order_id: string }[]
  if (rows[0]) return signLicense(iid, rows[0].order_id)
  // a paid order that didn't get its license row yet (shouldn't happen, but heal it)
  const paid = await sql()`SELECT * FROM reelfly_orders WHERE iid = ${iid} AND status = 'paid' ORDER BY paid_at DESC LIMIT 1` as Order[]
  if (paid[0]) { await markPaid(paid[0], 'healed'); return signLicense(iid, paid[0].id) }
  return null
}

// ---------- installs and the 15-minute free trial (the extension reports its install ID, version and trial start)
export async function touchInstall(iid: string, trialStartedAt: number | null, version: string) {
  await ensureTables()
  const at = trialStartedAt && trialStartedAt > 1.6e12 && trialStartedAt <= Date.now() + 60000 ? new Date(trialStartedAt).toISOString() : null
  const rows = await sql()`INSERT INTO reelfly_installs (iid, trial_started_at, version) VALUES (${iid}, ${at}, ${version || null})
    ON CONFLICT (iid) DO UPDATE SET last_seen = now(), pings = reelfly_installs.pings + 1, version = coalesce(EXCLUDED.version, reelfly_installs.version),
      trial_started_at = CASE WHEN reelfly_installs.trial_started_at IS NULL THEN EXCLUDED.trial_started_at
        WHEN EXCLUDED.trial_started_at IS NULL THEN reelfly_installs.trial_started_at ELSE least(reelfly_installs.trial_started_at, EXCLUDED.trial_started_at) END
    RETURNING trial_started_at` as { trial_started_at: string | null }[]
  const t = rows[0]?.trial_started_at
  return t ? new Date(t).getTime() : null
}

/** Premium given by hand (a gift, a cash payment, a support case). */
export async function grantPremium(iid: string, by: string, info: { name?: string; email?: string; phone?: string; amount?: number; trx?: string }) {
  await ensureTables()
  const id = 'RF-' + Date.now().toString(36).toUpperCase() + '-' + randomBytes(3).toString('hex').toUpperCase()
  await sql()`INSERT INTO reelfly_orders (id, iid, email, amount, method, payment_ref, payer, buyer_name) VALUES (${id}, ${iid}, ${info.email || null}, ${info.amount ?? 0}, 'manual', ${info.trx || null}, ${info.phone || null}, ${info.name || null})`
  const o = await getOrder(id)
  if (o) await markPaid(o, `given by ${by}`)
  return id
}

// Same purchase on another computer / after reinstalling: the Transaction ID of the payment.
export async function restoreByTrx(trx: string, iid: string) {
  await ensureTables()
  const orders = await sql()`SELECT * FROM reelfly_orders WHERE payment_ref = ${trx} AND status = 'paid' LIMIT 1` as Order[]
  const o = orders[0]
  if (!o) return { ok: false as const, reason: 'No confirmed purchase was found for this Transaction ID.' }
  const devices = await sql()`SELECT iid FROM reelfly_licenses WHERE order_id = ${o.id} AND revoked = false` as { iid: string }[]
  if (!devices.some((d) => d.iid === iid) && devices.length >= MAX_DEVICES) return { ok: false as const, reason: `This purchase is already used on ${MAX_DEVICES} computers. Email us to move it.` }
  await sql()`INSERT INTO reelfly_licenses (iid, order_id, email) VALUES (${iid}, ${o.id}, ${o.email}) ON CONFLICT (iid) DO UPDATE SET order_id = EXCLUDED.order_id, revoked = false`
  await logEvent(o.id, 'restored', { iid, by: 'trx' })
  return { ok: true as const, token: signLicense(iid, o.id) }
}

// Same purchase on another computer / after reinstalling: the email used at checkout.
// Restoring by email proves the email first: a 6-digit code goes to that inbox, good for 15 minutes and 5 tries.
// Anyone who only knows a buyer's address gets nothing. The answer is the same whether or not the email bought.
const restoreHash = (email: string, iid: string, code: string) => createHmac('sha256', process.env.AUTH_SECRET ?? 'reelfly').update(`reelfly-restore|${email}|${iid}|${code}`).digest('hex')
export async function startEmailRestore(email: string, iid: string) {
  await ensureTables()
  const paid = await sql()`SELECT 1 FROM reelfly_orders WHERE email = ${email} AND status = 'paid' LIMIT 1`
  if (!paid.length) return
  const recent = await sql()`SELECT count(*)::int AS n FROM reelfly_restore_codes WHERE email = ${email} AND created_at > now() - interval '1 hour'`
  if ((recent[0]?.n as number) >= 3) return
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  await sql()`INSERT INTO reelfly_restore_codes (email, iid, code_hash, expires_at) VALUES (${email}, ${iid}, ${restoreHash(email, iid, code)}, now() + interval '15 minutes')`
  const { sendMail } = await import('./send-mail')
  await sendMail({
    fromName: 'ReelFly', to: email, subject: `Your ReelFly restore code: ${code}`,
    text: `Your code to restore ReelFly Premium is ${code}. It works for 15 minutes. If you didn't ask for it, you can ignore this email.`,
    html: `<p>Your code to restore ReelFly Premium is</p><p style="font-size:26px;font-weight:700;letter-spacing:4px">${code}</p><p>It works for 15 minutes. If you didn't ask for it, you can ignore this email.</p>`,
  })
  await logEvent(null, 'restore_code_sent', { iid })
}
export async function finishEmailRestore(email: string, iid: string, code: string) {
  await ensureTables()
  const rows = await sql()`SELECT * FROM reelfly_restore_codes WHERE email = ${email} AND iid = ${iid} AND expires_at > now() ORDER BY id DESC LIMIT 1` as { id: number; code_hash: string; attempts: number }[]
  const r = rows[0]
  if (!r || r.attempts >= 5) return { ok: false as const, reason: 'That code has expired. Ask for a new one.' }
  const given = Buffer.from(restoreHash(email, iid, code)), expected = Buffer.from(r.code_hash)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    await sql()`UPDATE reelfly_restore_codes SET attempts = attempts + 1 WHERE id = ${r.id}`
    return { ok: false as const, reason: 'That code is not right.' }
  }
  await sql()`DELETE FROM reelfly_restore_codes WHERE email = ${email}`
  return restoreByEmail(email, iid)
}

async function restoreByEmail(email: string, iid: string) {
  await ensureTables()
  const orders = await sql()`SELECT * FROM reelfly_orders WHERE email = ${email} AND status = 'paid' ORDER BY paid_at ASC LIMIT 1` as Order[]
  const o = orders[0]
  if (!o) return { ok: false as const, reason: 'No purchase was found for this email.' }
  const devices = await sql()`SELECT iid FROM reelfly_licenses WHERE order_id = ${o.id} AND revoked = false` as { iid: string }[]
  if (!devices.some((d) => d.iid === iid) && devices.length >= MAX_DEVICES) return { ok: false as const, reason: `This purchase is already used on ${MAX_DEVICES} computers. Contact support to move it.` }
  await sql()`INSERT INTO reelfly_licenses (iid, order_id, email) VALUES (${iid}, ${o.id}, ${email}) ON CONFLICT (iid) DO UPDATE SET order_id = EXCLUDED.order_id, revoked = false`
  await logEvent(o.id, 'restored', { iid })
  return { ok: true as const, token: signLicense(iid, o.id) }
}

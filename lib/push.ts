import { createCipheriv, createECDH, createHmac, createPrivateKey, generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import { after } from 'next/server'
import { sql } from './db'
import { setupOnce } from './schema'

// Browser push notifications (Web Push, RFC 8030/8291/8292), so a PC shows "New message from X" even with the site
// closed. The keys that sign our pushes (VAPID) are made once and kept in the database, so no secret is typed or
// copied anywhere. ALPHA 12 pushes never carry message text: only who wrote, so chats stay end-to-end encrypted.
const b64u = (b: Buffer) => b.toString('base64url')
const fromB64u = (s: string) => Buffer.from(s, 'base64url')

let ready: Promise<unknown> | null = null
async function ensure() {
  ready ??= setupOnce('push', async () => {
    const db = sql()
    await db`CREATE TABLE IF NOT EXISTS push_subs (endpoint text PRIMARY KEY, user_id int, p256dh text NOT NULL, auth text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), last_ok timestamptz)`
    await db`CREATE INDEX IF NOT EXISTS push_subs_user_idx ON push_subs (user_id)`
    await db`CREATE TABLE IF NOT EXISTS push_vapid (id int PRIMARY KEY, pub text NOT NULL, d text NOT NULL)`
  }).catch(e => { ready = null; throw e })
  await ready
}

let vapid: Promise<{ pub: string; d: string }> | null = null
async function keys() {
  vapid ??= (async () => {
    await ensure()
    const db = sql()
    let r = await db`SELECT pub, d FROM push_vapid WHERE id = 1`
    if (!r.length) {
      const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
      const jwk = privateKey.export({ format: 'jwk' }) as { d: string; x: string; y: string }
      const pub = b64u(Buffer.concat([Buffer.from([4]), fromB64u(jwk.x), fromB64u(jwk.y)]))
      await db`INSERT INTO push_vapid (id, pub, d) VALUES (1, ${pub}, ${jwk.d}) ON CONFLICT DO NOTHING`
      r = await db`SELECT pub, d FROM push_vapid WHERE id = 1`
    }
    return { pub: r[0].pub as string, d: r[0].d as string }
  })().catch(e => { vapid = null; throw e })
  return vapid
}
export const publicKey = async () => (await keys()).pub

export async function saveSub(userId: number | null, body: Record<string, unknown>) {
  const s = body.subscription as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | undefined
  const endpoint = s?.endpoint, p256dh = s?.keys?.p256dh, auth = s?.keys?.auth
  if (typeof endpoint !== 'string' || !/^https:\/\/[^\s]{10,900}$/.test(endpoint) || typeof p256dh !== 'string' || typeof auth !== 'string' || fromB64u(p256dh).length !== 65 || fromB64u(auth).length !== 16) throw new Error('That subscription is not valid.')
  await ensure()
  await sql()`INSERT INTO push_subs (endpoint, user_id, p256dh, auth) VALUES (${endpoint}, ${userId}, ${p256dh}, ${auth})
    ON CONFLICT (endpoint) DO UPDATE SET user_id = ${userId}, p256dh = ${p256dh}, auth = ${auth}`
}
export async function dropSub(endpoint: unknown) {
  if (typeof endpoint !== 'string') return
  await ensure()
  await sql()`DELETE FROM push_subs WHERE endpoint = ${endpoint}`
}

// RFC 8291 (aes128gcm) encryption of one payload for one browser.
function encrypt(p256dh: string, auth: string, payload: Buffer) {
  const ua = fromB64u(p256dh), secret = fromB64u(auth)
  const ecdh = createECDH('prime256v1'); ecdh.generateKeys()
  const as = ecdh.getPublicKey()
  const shared = ecdh.computeSecret(ua)
  const hmac = (k: Buffer, d: Buffer) => createHmac('sha256', k).update(d).digest()
  const ikm = hmac(hmac(secret, shared), Buffer.concat([Buffer.from('WebPush: info\0'), ua, as, Buffer.from([1])]))
  const salt = randomBytes(16)
  const prk = hmac(salt, ikm)
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16)
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12)
  const c = createCipheriv('aes-128-gcm', cek, nonce)
  const body = Buffer.concat([c.update(Buffer.concat([payload, Buffer.from([2])])), c.final(), c.getAuthTag()])
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096)
  return Buffer.concat([salt, rs, Buffer.from([as.length]), as, body])
}

async function vapidHeader(endpoint: string) {
  const k = await keys()
  const pub = fromB64u(k.pub)
  const key = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: k.d, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: 'jwk' })
  const head = b64u(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = b64u(Buffer.from(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:no-reply@bappi.online' })))
  const sig = sign('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' })
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${k.pub}`
}

export type PushPayload = { title: string; body: string; url: string; tag?: string; call?: 'ringing' | 'missed' }
async function sendOne(sub: { endpoint: string; p256dh: string; auth: string }, payload: PushPayload) {
  try {
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: payload.call === 'ringing' ? '40' : '86400', Urgency: 'high', Authorization: await vapidHeader(sub.endpoint) },
      body: new Uint8Array(encrypt(sub.p256dh, sub.auth, Buffer.from(JSON.stringify(payload)))),
      signal: AbortSignal.timeout(8000),
    })
    if (res.status === 404 || res.status === 410) await sql()`DELETE FROM push_subs WHERE endpoint = ${sub.endpoint}`
    else if (res.ok) await sql()`UPDATE push_subs SET last_ok = now() WHERE endpoint = ${sub.endpoint}`
  } catch { /* one browser failing never stops the rest */ }
}
async function sendAll(subs: Record<string, unknown>[], payload: PushPayload) {
  const list = subs.map(s => ({ endpoint: s.endpoint as string, p256dh: s.p256dh as string, auth: s.auth as string }))
  for (let i = 0; i < list.length; i += 20) await Promise.all(list.slice(i, i + 20).map(s => sendOne(s, payload)))
}

// Run after the response is sent (falls back to a plain background promise outside a request, for example in tests).
export function later(task: () => Promise<unknown>) {
  const safe = () => task().catch(e => console.error('Push failed', e))
  try { after(safe) } catch { void safe() }
}

// A new ALPHA 12 message: tell the other people in the chat who have push turned on, unless they are on the site
// right now (the chat popup already rings there), muted the chat, turned notifications off or blocked the sender.
export async function pushNewMessage(convId: string, senderId: number) {
  await ensure()
  const db = sql()
  const info = await db`SELECT c.type, u.name FROM msg_conversations c, app_users u WHERE c.id = ${convId} AND u.id = ${senderId}`
  if (!info.length) return
  const subs = await db`SELECT s.endpoint, s.p256dh, s.auth, s.user_id FROM push_subs s
    JOIN msg_members m ON m.user_id = s.user_id AND m.conv_id = ${convId} AND m.left_at IS NULL
    LEFT JOIN msg_prefs p ON p.user_id = s.user_id
    LEFT JOIN msg_chat_prefs cp ON cp.user_id = s.user_id AND cp.conv_id = ${convId}
    LEFT JOIN msg_presence ps ON ps.user_id = s.user_id
    WHERE s.user_id <> ${senderId}
      AND coalesce((p.prefs->>'notify')::boolean, true) AND NOT coalesce((cp.prefs->>'muted')::boolean, false)
      AND (ps.seen_at IS NULL OR ps.seen_at < now() - interval '40 seconds')
      AND NOT EXISTS (SELECT 1 FROM msg_blocks b WHERE b.blocker_id = s.user_id AND b.blocked_id = ${senderId})`
  if (!subs.length) return
  const name = info[0].name as string
  await sendAll(subs, {
    title: info[0].type === 'group' ? `${name} · group chat` : name,
    body: info[0].type === 'group' ? `${name} sent a message in a group on ALPHA 12` : `New message from ${name} on ALPHA 12`,
    url: `/messages?c=${encodeURIComponent(convId)}`, tag: `c-${convId}`,
  })
}

// Someone is calling (or called and got no answer). Sent even when the person was just on the site: their tab may be
// in the background, where browsers slow pages down too much to ring in time. The browser decides what to show.
export async function pushCall(callId: string, convId: string, callerId: number, calleeId: number, missed: boolean) {
  await ensure()
  const db = sql()
  const subs = await db`SELECT s.endpoint, s.p256dh, s.auth FROM push_subs s
    LEFT JOIN msg_prefs p ON p.user_id = s.user_id
    LEFT JOIN msg_chat_prefs cp ON cp.user_id = s.user_id AND cp.conv_id = ${convId}
    WHERE s.user_id = ${calleeId} AND coalesce((p.prefs->>'notify')::boolean, true) AND NOT coalesce((cp.prefs->>'muted')::boolean, false)`
  if (!subs.length) return
  const u = await db`SELECT name FROM app_users WHERE id = ${callerId}`
  const name = (u[0]?.name as string) ?? 'Someone'
  await sendAll(subs, {
    title: missed ? name : `📞 ${name}`, body: missed ? 'Missed audio call on ALPHA 12' : 'is calling you on ALPHA 12. Click to answer.',
    url: `/messages?c=${encodeURIComponent(convId)}`, tag: `call-${callId}`, call: missed ? 'missed' : 'ringing',
  })
}

// Someone started a call in a group. The group's name is encrypted, so the notification can't say it.
export async function pushGroupCall(callId: string, convId: string, callerId: number) {
  await ensure()
  const db = sql()
  const subs = await db`SELECT s.endpoint, s.p256dh, s.auth FROM push_subs s
    JOIN msg_members m ON m.user_id = s.user_id AND m.conv_id = ${convId} AND m.left_at IS NULL
    LEFT JOIN msg_prefs p ON p.user_id = s.user_id
    LEFT JOIN msg_chat_prefs cp ON cp.user_id = s.user_id AND cp.conv_id = ${convId}
    WHERE s.user_id <> ${callerId} AND coalesce((p.prefs->>'notify')::boolean, true) AND NOT coalesce((cp.prefs->>'muted')::boolean, false)`
  if (!subs.length) return
  const u = await db`SELECT name FROM app_users WHERE id = ${callerId}`
  await sendAll(subs, { title: `📞 ${(u[0]?.name as string) ?? 'Someone'}`, body: 'started a group call on ALPHA 12. Click to join.', url: `/messages?c=${encodeURIComponent(convId)}`, tag: `call-${callId}`, call: 'ringing' })
}

// A site notification (the bell): push it to the same people who can see it.
export async function pushNote(n: { audience: string; userId?: number | null; title: string; body?: string; link?: string; id: number }) {
  await ensure()
  const db = sql()
  const subs = n.audience === 'all' ? await db`SELECT endpoint, p256dh, auth FROM push_subs`
    : n.audience === 'users' ? await db`SELECT endpoint, p256dh, auth FROM push_subs WHERE user_id IS NOT NULL`
      : n.audience === 'admins' ? await db`SELECT s.endpoint, s.p256dh, s.auth FROM push_subs s JOIN app_users u ON u.id = s.user_id WHERE u.role IN ('admin', 'super_admin')`
        : n.userId ? await db`SELECT endpoint, p256dh, auth FROM push_subs WHERE user_id = ${n.userId}` : []
  if (!subs.length) return
  const link = n.link && n.link.startsWith('/') ? n.link : '/'
  await sendAll(subs, { title: n.title.slice(0, 120), body: (n.body ?? '').slice(0, 200), url: link, tag: `n-${n.id}` })
}

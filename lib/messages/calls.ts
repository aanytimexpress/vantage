import { sql } from '../db'
import { later, pushCall, pushGroupCall } from '../push'
import type { User } from '../users'
import { poke } from './live'
import { MsgError, activeMembers, blockedBetween, membership, num, sealedOk, touch, validId } from './server'

// Audio calls between the two people of a direct chat. The sound never passes through this site: the two browsers
// connect to each other (WebRTC, always encrypted). The server only passes on their connection details, which arrive
// sealed with the chat's own key, so nobody here can put themselves in the middle of a call.
export const RING_SECONDS = 45
const LOST_SECONDS = 50 // both sides check in every few seconds; silence this long means the browser is gone
const CALLS_PER_10_MIN = 20

type Sealed = { v: number; iv: string; ct: string }
const clean = (s: unknown): Sealed | null => {
  const x = s as Sealed
  return x && Number.isInteger(x.v) && sealedOk(x, 40_000) ? { v: x.v, iv: x.iv, ct: x.ct } : null
}

// Ends a call once, whoever asks first, and leaves a line in the chat ("Audio call · 3:05", "Missed audio call").
async function finish(id: string, result: 'ended' | 'missed' | 'declined' | 'failed') {
  const db = sql()
  const rows = await db`UPDATE msg_calls SET status = 'ended', ended_at = now(), offer = NULL, answer = NULL,
      result = CASE WHEN answered_at IS NULL THEN ${result === 'declined' ? 'declined' : 'missed'} ELSE ${result === 'failed' ? 'failed' : 'ended'} END
    WHERE id = ${id} AND status <> 'ended'
    RETURNING conv_id, caller_id, callee_id, result, COALESCE(round(extract(epoch FROM LEAST(now(), COALESCE(GREATEST(caller_seen, callee_seen), now()) + interval '10 seconds') - answered_at)), 0) AS secs`
  const r = rows[0]
  if (!r) return
  await db`INSERT INTO msg_messages (conv_id, sender_id, kind, system) VALUES (${r.conv_id as string}, ${num(r.caller_id)}, 'system', ${JSON.stringify({ e: 'call', result: r.result, secs: Math.max(0, num(r.secs)) })}::jsonb)`
  await touch(r.conv_id as string)
  later(() => poke([num(r.caller_id), num(r.callee_id)], { k: 'call' }))
  if (r.result === 'missed') later(() => pushCall(id, r.conv_id as string, num(r.caller_id), num(r.callee_id), true))
}

// My open call, if any. Calls nobody ended (a closed browser, a dead connection) are ended here.
async function openCall(me: number) {
  const rows = await sql()`SELECT c.*, u.name AS caller_name, u.avatar_url AS caller_avatar,
      (c.status = 'ringing' AND c.created_at < now() - make_interval(secs => ${RING_SECONDS + 5})) AS unanswered,
      (c.status = 'ringing' AND c.caller_seen < now() - interval '20 seconds') AS caller_gone,
      (c.status = 'active' AND LEAST(c.caller_seen, c.callee_seen) < now() - make_interval(secs => ${LOST_SECONDS})) AS lost
    FROM msg_calls c JOIN app_users u ON u.id = c.caller_id
    WHERE c.status <> 'ended' AND NOT c.is_group AND (c.caller_id = ${me} OR c.callee_id = ${me}) ORDER BY c.created_at DESC`
  let open: Record<string, unknown> | null = null
  for (const r of rows) {
    if (r.unanswered || r.caller_gone || r.lost) await finish(r.id as string, r.lost ? 'ended' : 'missed')
    else open ??= r
  }
  return open
}

// A call ringing for me right now, for the chat page (with the sealed offer).
export async function incoming(me: number) {
  const c = await openCall(me)
  if (!c || num(c.callee_id) !== me || c.status !== 'ringing') return null
  return { id: c.id as string, convId: c.conv_id as string, from: num(c.caller_id), name: c.caller_name as string, avatarUrl: (c.caller_avatar as string) ?? null, offer: c.offer }
}

export async function startCall(me: User, body: Record<string, unknown>) {
  const { id, convId } = body, offer = clean(body.offer)
  if (!validId(id) || !validId(convId) || !offer) throw new MsgError(400, 'That call is not valid.')
  const m = await membership(convId, me.id)
  if (m.type !== 'direct' || !m.active) throw new MsgError(400, 'Calls work in chats between two people.')
  if (offer.v !== m.keyVersion) throw new MsgError(409, 'The chat key just changed. Call again.')
  const other = (await activeMembers(convId)).find(u => u !== me.id)
  if (!other || (await blockedBetween(me.id, other)).length) throw new MsgError(403, 'You can’t call this person.')
  const db = sql()
  if (num((await db`SELECT count(*) AS n FROM msg_calls WHERE caller_id = ${me.id} AND created_at > now() - interval '10 minutes'`)[0].n) >= CALLS_PER_10_MIN) throw new MsgError(429, 'Too many calls in a short time. Try again in a few minutes.')
  if (await inGroupCall(me.id)) throw new MsgError(409, 'You are already in a group call.')
  const mine = await openCall(me.id)
  if (mine) throw new MsgError(409, num(mine.callee_id) === me.id && mine.status === 'ringing' ? 'They are calling you right now.' : 'You are already in a call on another tab or device.')
  if (await inGroupCall(other) || await openCall(other)) throw new MsgError(409, 'They are in another call.')
  await db`INSERT INTO msg_calls (id, conv_id, caller_id, callee_id, offer) VALUES (${id}, ${convId}, ${me.id}, ${other}, ${JSON.stringify(offer)}::jsonb) ON CONFLICT DO NOTHING`
  later(() => Promise.all([poke([other], { k: 'call' }), pushCall(id, convId, me.id, other, false)]))
  return { ok: true, ring: RING_SECONDS }
}

// The first device to accept gets the call.
export async function answerCall(me: User, body: Record<string, unknown>) {
  const answer = clean(body.answer)
  if (!validId(body.id) || !answer) throw new MsgError(400, 'That call is not valid.')
  const rows = await sql()`UPDATE msg_calls SET status = 'active', answer = ${JSON.stringify(answer)}::jsonb, answered_at = now(), callee_seen = now()
    WHERE id = ${body.id} AND callee_id = ${me.id} AND status = 'ringing' RETURNING id, caller_id`
  if (!rows.length) throw new MsgError(410, 'This call has already ended or was answered on another device.')
  later(() => poke([num(rows[0].caller_id), me.id], { k: 'call' }))
  return { ok: true }
}

// Each side of a call checks in: am I still in it, did they answer, did they hang up?
export async function pollCall(me: User, body: Record<string, unknown>) {
  if (!validId(body.id)) throw new MsgError(400, 'That call is not valid.')
  const db = sql()
  const rows = await db`UPDATE msg_calls SET caller_seen = CASE WHEN caller_id = ${me.id} THEN now() ELSE caller_seen END, callee_seen = CASE WHEN callee_id = ${me.id} THEN now() ELSE callee_seen END
    WHERE id = ${body.id} AND (caller_id = ${me.id} OR callee_id = ${me.id}) RETURNING status, result, caller_id, answer,
      (status = 'active' AND LEAST(caller_seen, callee_seen) < now() - make_interval(secs => ${LOST_SECONDS})) AS lost`
  const r = rows[0]
  if (!r) throw new MsgError(404, 'That call was not found.')
  if (r.lost) { await finish(body.id, 'ended'); return { status: 'ended', result: 'ended' } }
  return { status: r.status as string, result: (r.result as string) ?? null, answer: num(r.caller_id) === me.id ? r.answer ?? null : null }
}

export async function endCall(me: User, body: Record<string, unknown>) {
  if (!validId(body.id)) throw new MsgError(400, 'That call is not valid.')
  const c = (await sql()`SELECT caller_id, callee_id FROM msg_calls WHERE id = ${body.id} AND (caller_id = ${me.id} OR callee_id = ${me.id})`)[0]
  if (!c) throw new MsgError(404, 'That call was not found.')
  await finish(body.id, body.failed ? 'failed' : num(c.callee_id) === me.id ? 'declined' : 'missed')
  return { ok: true }
}

// ---------- group calls ----------
// Everyone in the call connects to everyone else directly, so the sound stays between them here too. That limits how
// many can join: every person sends their voice (and screen) once to each other person.
export const GROUP_MAX = 8
async function inGroupCall(user: number) {
  return (await sql()`SELECT 1 FROM msg_call_people p JOIN msg_calls c ON c.id = p.call_id WHERE p.user_id = ${user} AND p.left_at IS NULL AND c.status <> 'ended' AND p.seen_at > now() - interval '35 seconds' LIMIT 1`).length > 0
}
async function finishGroup(id: string) {
  const db = sql()
  const r = (await db`UPDATE msg_calls SET status = 'ended', ended_at = now(), result = 'ended' WHERE id = ${id} AND status <> 'ended' RETURNING conv_id, caller_id,
    GREATEST(0, round(extract(epoch FROM COALESCE((SELECT max(COALESCE(left_at, seen_at)) FROM msg_call_people WHERE call_id = ${id}), now()) - created_at))) AS secs, (SELECT count(*) FROM msg_call_people WHERE call_id = ${id}) AS n`)[0]
  if (!r) return
  await db`DELETE FROM msg_call_signals WHERE call_id = ${id}`
  await db`INSERT INTO msg_messages (conv_id, sender_id, kind, system) VALUES (${r.conv_id as string}, ${num(r.caller_id)}, 'system', ${JSON.stringify({ e: 'call', group: true, result: num(r.n) > 1 ? 'ended' : 'missed', secs: num(r.secs) })}::jsonb)`
  await touch(r.conv_id as string)
  await tellGroup(r.conv_id as string)
}
const tellGroup = async (convId: string) => poke(await activeMembers(convId), { k: 'call' })

// Group calls running in my groups right now. One where nobody is left is closed here.
export async function groupCalls(me: number) {
  const rows = await sql()`SELECT c.id, c.conv_id, c.caller_id, c.created_at, (c.created_at > now() - make_interval(secs => ${RING_SECONDS})) AS fresh, u.name AS caller_name,
      ARRAY(SELECT p.user_id FROM msg_call_people p WHERE p.call_id = c.id AND p.left_at IS NULL AND p.seen_at > now() - interval '35 seconds' ORDER BY p.seq) AS people,
      EXISTS (SELECT 1 FROM msg_call_people p WHERE p.call_id = c.id AND p.user_id = ${me}) AS was_in
    FROM msg_calls c JOIN msg_members m ON m.conv_id = c.conv_id AND m.user_id = ${me} AND m.left_at IS NULL JOIN app_users u ON u.id = c.caller_id WHERE c.is_group AND c.status <> 'ended'`
  const out = []
  for (const r of rows) {
    const people = (r.people as unknown[]).map(num)
    if (!people.length) { await finishGroup(r.id as string); continue }
    out.push({ id: r.id as string, convId: r.conv_id as string, from: num(r.caller_id), name: r.caller_name as string, people, startedAt: new Date(r.created_at as string).toISOString(), ring: !!r.fresh && !r.was_in && num(r.caller_id) !== me })
  }
  return out
}
// Starts a group call, or joins the one that is already running in that group.
export async function joinGroup(me: User, body: Record<string, unknown>) {
  const { id, convId } = body
  if (!validId(convId)) throw new MsgError(400, 'That call is not valid.')
  const m = await membership(convId, me.id)
  if (m.type !== 'group' || !m.active) throw new MsgError(403, 'You are not in this group.')
  if (await openCall(me.id)) throw new MsgError(409, 'You are already in a call.')
  const db = sql()
  let call = (await groupCalls(me.id)).find(c => c.convId === convId)
  const started = !call
  if (!call) {
    if (!validId(id)) throw new MsgError(400, 'That call has ended.')
    if (num((await db`SELECT count(*) AS n FROM msg_calls WHERE caller_id = ${me.id} AND created_at > now() - interval '10 minutes'`)[0].n) >= CALLS_PER_10_MIN) throw new MsgError(429, 'Too many calls in a short time. Try again in a few minutes.')
    // only one call per group, also when two people press the button at the same moment
    await db`INSERT INTO msg_calls (id, conv_id, caller_id, callee_id, status, answered_at, is_group) SELECT ${id}, ${convId}, ${me.id}, 0, 'active', now(), true
      WHERE NOT EXISTS (SELECT 1 FROM msg_calls WHERE conv_id = ${convId} AND is_group AND status <> 'ended') ON CONFLICT DO NOTHING`
    const row = (await db`SELECT id FROM msg_calls WHERE conv_id = ${convId} AND is_group AND status <> 'ended' ORDER BY created_at LIMIT 1`)[0]
    if (!row) throw new MsgError(409, 'The call did not start. Try again.')
    call = { id: row.id as string, convId, from: me.id, name: me.name, people: [], startedAt: '', ring: false }
  }
  if (call.people.filter(p => p !== me.id).length >= GROUP_MAX) throw new MsgError(409, `This call is full (${GROUP_MAX} people).`)
  await db`DELETE FROM msg_call_people WHERE user_id = ${me.id} AND call_id <> ${call.id} AND left_at IS NULL`
  const seq = num((await db`INSERT INTO msg_call_people (call_id, user_id, seq) VALUES (${call.id}, ${me.id}, nextval('msg_call_seq')) ON CONFLICT (call_id, user_id) DO UPDATE SET seq = nextval('msg_call_seq'), seen_at = now(), left_at = NULL RETURNING seq`)[0].seq)
  const callId = call.id
  later(() => Promise.all([tellGroup(convId), started ? pushGroupCall(callId, convId, me.id) : null]))
  return { id: callId, seq }
}
async function inCall(me: number, id: unknown) {
  if (!validId(id)) throw new MsgError(400, 'That call is not valid.')
  const r = (await sql()`UPDATE msg_call_people p SET seen_at = now() FROM msg_calls c WHERE c.id = p.call_id AND p.call_id = ${id} AND p.user_id = ${me} AND p.left_at IS NULL AND c.status <> 'ended' RETURNING p.seq, c.conv_id`)[0]
  if (!r) throw new MsgError(410, 'This call has ended.')
  return { id, seq: num(r.seq), convId: r.conv_id as string }
}
export async function pollGroup(me: User, body: Record<string, unknown>) {
  const c = await inCall(me.id, body.id), db = sql(), after = Number.isInteger(body.after) ? body.after as number : 0
  const [people, signals] = await Promise.all([
    db`SELECT user_id, seq FROM msg_call_people WHERE call_id = ${c.id} AND user_id <> ${me.id} AND left_at IS NULL AND seen_at > now() - interval '35 seconds' ORDER BY seq`,
    db`SELECT id, from_id, data FROM msg_call_signals WHERE call_id = ${c.id} AND to_id = ${me.id} AND id > ${after} ORDER BY id LIMIT 50`,
  ])
  return { people: people.map(p => ({ id: num(p.user_id), seq: num(p.seq) })), signals: signals.map(s => ({ id: num(s.id), from: num(s.from_id), ...(s.data as Record<string, unknown>) })) }
}
export async function signalGroup(me: User, body: Record<string, unknown>) {
  const c = await inCall(me.id, body.id), sealed = clean(body.sealed), to = body.to
  if (!sealed || !Number.isInteger(to) || (body.kind !== 'offer' && body.kind !== 'answer') || !Number.isInteger(body.seq) || !Number.isInteger(body.toSeq) || !Number.isInteger(body.n)) throw new MsgError(400, 'That is not valid.')
  const db = sql()
  if (num((await db`SELECT count(*) AS n FROM msg_call_signals WHERE call_id = ${c.id} AND from_id = ${me.id} AND at > now() - interval '1 minute'`)[0].n) > 80) throw new MsgError(429, 'Slow down a little.')
  await db`INSERT INTO msg_call_signals (call_id, from_id, to_id, data) SELECT ${c.id}, ${me.id}, user_id, ${JSON.stringify({ kind: body.kind, seq: body.seq, toSeq: body.toSeq, n: body.n, sealed })}::jsonb FROM msg_call_people WHERE call_id = ${c.id} AND user_id = ${to as number} AND left_at IS NULL`
  later(() => poke([to as number], { k: 'call' }))
  return { ok: true }
}
export async function leaveGroup(me: User, body: Record<string, unknown>) {
  if (!validId(body.id)) throw new MsgError(400, 'That call is not valid.')
  const r = (await sql()`UPDATE msg_call_people p SET left_at = now() FROM msg_calls c WHERE c.id = p.call_id AND p.call_id = ${body.id} AND p.user_id = ${me.id} AND p.left_at IS NULL RETURNING c.conv_id,
    (SELECT count(*) FROM msg_call_people o WHERE o.call_id = ${body.id} AND o.user_id <> ${me.id} AND o.left_at IS NULL AND o.seen_at > now() - interval '35 seconds') AS others`)[0]
  if (!r) return { ok: true }
  if (!num(r.others)) await finishGroup(body.id)
  else later(() => tellGroup(r.conv_id as string))
  return { ok: true }
}

// Where the browsers find each other. STUN is enough on most home connections. Some mobile and office networks need
// a relay (TURN): it is used when CLOUDFLARE_TURN_KEY_ID and CLOUDFLARE_TURN_API_TOKEN are set in Vercel. The relay
// only forwards encrypted sound.
export async function iceServers(me: User) {
  const stun = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }]
  const key = process.env.CLOUDFLARE_TURN_KEY_ID?.trim(), token = process.env.CLOUDFLARE_TURN_API_TOKEN?.trim()
  if (!key || !token) return { iceServers: stun, relay: false }
  try {
    const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(key)}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 6 * 3600 }), signal: AbortSignal.timeout(4000), cache: 'no-store',
    })
    const data = await res.json() as { iceServers?: unknown }
    if (!res.ok || !data.iceServers) throw new Error(`status ${res.status}`)
    return { iceServers: Array.isArray(data.iceServers) ? data.iceServers : [data.iceServers], relay: true }
  } catch (e) {
    console.error('Call relay unavailable for user', me.id, e instanceof Error ? e.message : '')
    return { iceServers: stun, relay: false }
  }
}

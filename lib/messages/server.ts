import { NextResponse } from 'next/server'
import { sql } from '../db'
import { later, pushNewMessage } from '../push'
import { ensureExtras } from '../extras'
import { setupOnce } from '../schema'
import { poke, type Note } from './live'
import { currentUser, isAdmin } from '../session'
import type { User } from '../users'

// Messages: what the server keeps. Everything a person writes (text, emoji, reactions, file names, files, group names
// and photos) arrives already encrypted in their browser (lib/messages/crypto.ts) and is stored as ciphertext. The
// server only knows who is in which chat, who sent something when, and file sizes. Nothing here logs message content.
// A message can only be deleted by the person who sent it (deleteMessage).

export const MAX_FILE = 25 * 1024 * 1024
export const MAX_CT = 120_000 // one encrypted message (text up to ~80k characters)
export const MAX_META = 400_000 // encrypted group name + photo
export const MAX_GROUP = 100
const SEND_PER_MINUTE = 40
const FILES_PER_HOUR = 60
const CHATS_PER_HOUR = 30

export class MsgError extends Error { constructor(public status: number, message: string) { super(message) } }
export const fail = (error: unknown) => {
  if (error instanceof MsgError) return NextResponse.json({ error: error.message }, { status: error.status })
  // Only the error's kind and message go to the log, never a request body.
  console.error('messages failed', error instanceof Error ? `${error.name}: ${error.message.slice(0, 200)}` : 'unknown')
  return NextResponse.json({ error: 'Something went wrong. Try again in a minute.' }, { status: 500 })
}
export const noStore = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

let ready: Promise<unknown> | null = null
export async function ensureMessages() {
  ready ??= Promise.all([ensureExtras(), setupOnce('messages', async () => {
    const db = sql()
    await db`CREATE TABLE IF NOT EXISTS msg_pubkeys (user_id int NOT NULL, fp text NOT NULL, ecdh jsonb NOT NULL, ecdsa jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, fp))`
    await db`CREATE TABLE IF NOT EXISTS msg_keys (user_id int PRIMARY KEY, fp text NOT NULL, backup jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`
    await db`CREATE TABLE IF NOT EXISTS msg_conversations (
      id text PRIMARY KEY, type text NOT NULL, created_by int NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
      direct_key text UNIQUE, key_version int NOT NULL DEFAULT 1, members_version int NOT NULL DEFAULT 1, rotate_needed boolean NOT NULL DEFAULT false,
      enc_meta jsonb, meta_version int, last_message_id bigint NOT NULL DEFAULT 0, last_message_at timestamptz)`
    await db`CREATE TABLE IF NOT EXISTS msg_members (
      conv_id text NOT NULL, user_id int NOT NULL, role text NOT NULL DEFAULT 'member', joined_at timestamptz NOT NULL DEFAULT now(),
      join_message_id bigint NOT NULL DEFAULT 0, left_at timestamptz, left_message_id bigint, last_read_id bigint NOT NULL DEFAULT 0, typing_at timestamptz,
      PRIMARY KEY (conv_id, user_id))`
    await db`CREATE INDEX IF NOT EXISTS msg_members_user_idx ON msg_members (user_id)`
    await db`CREATE TABLE IF NOT EXISTS msg_wraps (conv_id text NOT NULL, version int NOT NULL, user_id int NOT NULL, wrap jsonb NOT NULL, PRIMARY KEY (conv_id, version, user_id))`
    await db`CREATE TABLE IF NOT EXISTS msg_messages (
      id bigserial PRIMARY KEY, conv_id text NOT NULL, sender_id int NOT NULL, sender_fp text, key_version int, kind text NOT NULL,
      iv text, ct text, sig text, system jsonb, created_at timestamptz NOT NULL DEFAULT now())`
    await db`CREATE INDEX IF NOT EXISTS msg_messages_conv_idx ON msg_messages (conv_id, id)`
    await db`CREATE INDEX IF NOT EXISTS msg_messages_sender_idx ON msg_messages (sender_id, created_at)`
    await db`CREATE TABLE IF NOT EXISTS msg_files (id text PRIMARY KEY, conv_id text NOT NULL, uploader_id int NOT NULL, pathname text NOT NULL, size int NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`
    await db`ALTER TABLE msg_files ADD COLUMN IF NOT EXISTS storage text NOT NULL DEFAULT 'blob'`
    // the key version a member joined at: they only ever get key versions after it (people added to a group later)
    await db`ALTER TABLE msg_members ADD COLUMN IF NOT EXISTS join_key_version int NOT NULL DEFAULT 0`
    await db`UPDATE msg_members m SET join_key_version = GREATEST(0, (SELECT min(w.version) FROM msg_wraps w WHERE w.conv_id = m.conv_id AND w.user_id = m.user_id) - 1)
      WHERE m.join_key_version = 0 AND m.join_message_id > 0 AND EXISTS (SELECT 1 FROM msg_wraps w WHERE w.conv_id = m.conv_id AND w.user_id = m.user_id)`
    await db`CREATE TABLE IF NOT EXISTS msg_uploads (id text PRIMARY KEY, conv_id text NOT NULL, uploader_id int NOT NULL, key text NOT NULL, upload_id text NOT NULL, size bigint NOT NULL, parts int NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`
    await db`CREATE TABLE IF NOT EXISTS msg_blocks (blocker_id int NOT NULL, blocked_id int NOT NULL, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (blocker_id, blocked_id))`
    await db`CREATE TABLE IF NOT EXISTS msg_reports (id serial PRIMARY KEY, reporter_id int NOT NULL, reported_id int, conv_id text, reason text NOT NULL, shared jsonb NOT NULL DEFAULT '[]', status text NOT NULL DEFAULT 'open', created_at timestamptz NOT NULL DEFAULT now())`
    await db`CREATE TABLE IF NOT EXISTS msg_unfriends (user_id int NOT NULL, other_id int NOT NULL, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, other_id))`
    await db`CREATE TABLE IF NOT EXISTS msg_pin4 (user_id int PRIMARY KEY, salt text NOT NULL, auth_hash text NOT NULL, share_enc text NOT NULL, blob jsonb NOT NULL, fails int NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now())`
    await db`CREATE TABLE IF NOT EXISTS msg_bans (user_id int PRIMARY KEY, by_id int, reason text, at timestamptz NOT NULL DEFAULT now())`
    await db`CREATE TABLE IF NOT EXISTS msg_presence (user_id int PRIMARY KEY, seen_at timestamptz NOT NULL DEFAULT now())`
    // audio calls (lib/messages/calls.ts): who called whom and when. offer/answer are encrypted, and cleared when it ends
    await db`CREATE TABLE IF NOT EXISTS msg_calls (id text PRIMARY KEY, conv_id text NOT NULL, caller_id int NOT NULL, callee_id int NOT NULL, status text NOT NULL DEFAULT 'ringing', result text,
      offer jsonb, answer jsonb, created_at timestamptz NOT NULL DEFAULT now(), answered_at timestamptz, ended_at timestamptz, caller_seen timestamptz NOT NULL DEFAULT now(), callee_seen timestamptz)`
    // group calls: who is in it now (seq: the later one calls the earlier one), and their sealed connection details
    await db`ALTER TABLE msg_calls ADD COLUMN IF NOT EXISTS is_group boolean NOT NULL DEFAULT false`
    await db`CREATE SEQUENCE IF NOT EXISTS msg_call_seq`
    await db`CREATE TABLE IF NOT EXISTS msg_call_people (call_id text NOT NULL, user_id int NOT NULL, seq bigint NOT NULL, seen_at timestamptz NOT NULL DEFAULT now(), left_at timestamptz, PRIMARY KEY (call_id, user_id))`
    await db`CREATE INDEX IF NOT EXISTS msg_call_people_user_idx ON msg_call_people (user_id) WHERE left_at IS NULL`
    await db`CREATE TABLE IF NOT EXISTS msg_call_signals (id bigserial PRIMARY KEY, call_id text NOT NULL, from_id int NOT NULL, to_id int NOT NULL, data jsonb NOT NULL, at timestamptz NOT NULL DEFAULT now())`
    await db`CREATE INDEX IF NOT EXISTS msg_call_signals_idx ON msg_call_signals (call_id, to_id, id)`
    await db`CREATE INDEX IF NOT EXISTS msg_calls_open_idx ON msg_calls (status) WHERE status <> 'ended'`
    await db`CREATE INDEX IF NOT EXISTS msg_calls_caller_idx ON msg_calls (caller_id, created_at)`
    await db`CREATE TABLE IF NOT EXISTS msg_prefs (user_id int PRIMARY KEY, prefs jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now())`
    await db`CREATE TABLE IF NOT EXISTS msg_chat_prefs (user_id int NOT NULL, conv_id text NOT NULL, prefs jsonb NOT NULL DEFAULT '{}', PRIMARY KEY (user_id, conv_id))`
    await db`CREATE TABLE IF NOT EXISTS msg_pins (conv_id text NOT NULL, message_id bigint NOT NULL, by_id int NOT NULL, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (conv_id, message_id))`
    // a file forwarded to another chat: the people there may open it too
    await db`CREATE TABLE IF NOT EXISTS msg_file_links (file_id text NOT NULL, conv_id text NOT NULL, by_id int NOT NULL, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (file_id, conv_id))`
    await db`ALTER TABLE msg_files ALTER COLUMN size TYPE bigint`
  })]).catch(error => { ready = null; throw error })
  await ready
}

export const num = (v: unknown) => Number(v ?? 0)
const iso = (v: unknown) => v ? new Date(v as string).toISOString() : null
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export const validId = (id: unknown): id is string => typeof id === 'string' && UUID.test(id)
const isFp = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{24}$/.test(v)
const b64 = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max && /^[A-Za-z0-9+/=]+$/.test(v)
const pubOk = (k: unknown) => {
  const j = k as Record<string, unknown>
  return !!j && j.kty === 'EC' && j.crv === 'P-256' && typeof j.x === 'string' && typeof j.y === 'string' && (j.x as string).length < 60 && (j.y as string).length < 60
}
const cleanPub = (k: Record<string, string>) => ({ kty: 'EC', crv: 'P-256', x: k.x, y: k.y })
const wrapOk = (w: unknown) => {
  const x = w as Record<string, unknown>
  return !!x && Number.isInteger(x.by) && isFp(x.byFp) && pubOk(x.epk) && b64(x.iv, 40) && b64(x.ct, 200) && b64(x.sig, 200)
}
const cleanWrap = (x: Record<string, unknown>) => ({ by: x.by, byFp: x.byFp, epk: cleanPub(x.epk as Record<string, string>), iv: x.iv, ct: x.ct, sig: x.sig })
export const sealedOk = (s: unknown, max: number) => { const x = s as Record<string, unknown>; return !!x && b64(x.iv, 40) && b64(x.ct, max) }

// The signed-in person, if they may use Messages.
export async function msgUser(): Promise<User> {
  const me = await currentUser().catch(() => null)
  if (!me) throw new MsgError(401, 'Sign in first.')
  await ensureMessages()
  const ban = await sql()`SELECT 1 FROM msg_bans WHERE user_id = ${me.id}`
  if (ban.length) throw new MsgError(403, 'ALPHA 12 is turned off for your account.')
  return me
}
export async function adminUser() {
  const me = await currentUser().catch(() => null)
  if (!me || !isAdmin(me.role)) throw new MsgError(403, 'Admins only.')
  await ensureMessages()
  return me
}

// ---------- keys ----------
export async function myKeys(userId: number) {
  const rows = await sql()`SELECT k.fp, k.backup, p.ecdh, p.ecdsa FROM msg_keys k JOIN msg_pubkeys p ON p.user_id = k.user_id AND p.fp = k.fp WHERE k.user_id = ${userId}`
  const r = rows[0]
  return r ? { fp: r.fp as string, backup: r.backup, pub: { ecdh: r.ecdh, ecdsa: r.ecdsa } } : null
}

// Saves my public keys and the PIN-encrypted backup. With reset, a new identity replaces the old one: chats I'm in
// get a new key from the other members the next time they open them (until then I can't read new messages there).
export async function saveKeys(userId: number, body: Record<string, unknown>) {
  const pub = body.pub as Record<string, unknown> | undefined
  const backup = cleanBackup(body.backup)
  if (!pub || !pubOk(pub.ecdh) || !pubOk(pub.ecdsa) || !isFp(body.fp)) throw new MsgError(400, 'Those keys are not valid.')
  if (!backup) throw new MsgError(400, 'That key backup is not valid.')
  const existing = await myKeys(userId)
  if (existing && body.changePin) {
    // A new Chat PIN for the same keys: only the backup changes.
    if (existing.fp !== body.fp) throw new MsgError(409, 'Your keys changed on another device. Reload and try again.')
    await sql()`UPDATE msg_keys SET backup = ${JSON.stringify(backup)}::jsonb, updated_at = now() WHERE user_id = ${userId}`
    return
  }
  if (existing && !body.reset) throw new MsgError(409, 'Your chat keys are already set up.')
  const db = sql()
  const ecdh = JSON.stringify(cleanPub(pub.ecdh as Record<string, string>)), ecdsa = JSON.stringify(cleanPub(pub.ecdsa as Record<string, string>))
  const bk = JSON.stringify(backup)
  await db.transaction([
    db`INSERT INTO msg_pubkeys (user_id, fp, ecdh, ecdsa) VALUES (${userId}, ${body.fp as string}, ${ecdh}::jsonb, ${ecdsa}::jsonb) ON CONFLICT DO NOTHING`,
    db`INSERT INTO msg_keys (user_id, fp, backup) VALUES (${userId}, ${body.fp as string}, ${bk}::jsonb)
       ON CONFLICT (user_id) DO UPDATE SET fp = EXCLUDED.fp, backup = EXCLUDED.backup, updated_at = now()`,
    ...(existing ? [db`DELETE FROM msg_pin4 WHERE user_id = ${userId}`] : []),
    ...(existing ? [db`UPDATE msg_conversations SET rotate_needed = true WHERE id IN (SELECT conv_id FROM msg_members WHERE user_id = ${userId} AND left_at IS NULL)`] : []),
  ])
}

// A key backup: v1 (old Chat PIN) or v2 (passkeys and recovery keys). Only its shape is checked: the server can't open it.
function cleanBackup(b: unknown) {
  const x = b as Record<string, unknown> | undefined
  if (!x) return null
  if (x.v === 1) return b64(x.salt, 40) && b64(x.iv, 40) && b64(x.ct, 4000) && Number.isInteger(x.rounds) && (x.rounds as number) >= 100_000 ? { v: 1, salt: x.salt, rounds: x.rounds, iv: x.iv, ct: x.ct } : null
  if (x.v !== 2 || !Array.isArray(x.entries) || x.entries.length > 20) return null
  const entries = []
  for (const e of x.entries as Record<string, unknown>[]) {
    if (!b64(e.salt, 60) || !b64(e.iv, 40) || !b64(e.ct, 4000)) return null
    if (e.kind === 'passkey' && typeof e.id === 'string' && /^[A-Za-z0-9_-]{8,700}$/.test(e.id)) entries.push({ kind: 'passkey', id: e.id, salt: e.salt, iv: e.iv, ct: e.ct })
    else if (e.kind === 'recovery') entries.push({ kind: 'recovery', salt: e.salt, iv: e.iv, ct: e.ct })
    else return null
  }
  return { v: 2, entries }
}

// ---------- 4-digit key ----------
// The backup locked with a 4-digit key also needs a random "server share", which is kept encrypted with the site's
// secret and handed out only after the right digits. 10 wrong tries in a row turn the 4-digit key off.
const PIN4_TRIES = 10
const shareBox = async () => {
  const s = process.env.AUTH_SECRET
  if (!s) throw new Error('AUTH_SECRET is not set')
  const raw = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(`alpha12-pin4-share|${s}`))
  return globalThis.crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}
const sha = async (v: string) => Buffer.from(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))).toString('base64')
export async function pin4Status(userId: number) {
  const r = (await sql()`SELECT salt, fails FROM msg_pin4 WHERE user_id = ${userId}`)[0]
  return r ? { exists: true, salt: r.salt as string, triesLeft: Math.max(0, PIN4_TRIES - num(r.fails)) } : { exists: false }
}
export async function pin4Set(userId: number, body: Record<string, unknown>) {
  const keys = await myKeys(userId)
  const blob = body.blob as Record<string, unknown> | undefined
  if (!keys || keys.fp !== body.fp) throw new MsgError(409, 'Your keys changed on another device. Reload and try again.')
  if (!b64(body.salt, 40) || !b64(body.auth, 60) || !b64(body.share, 60) || !blob || !b64(blob.iv, 40) || !b64(blob.ct, 4000)) throw new MsgError(400, 'That 4-digit key is not valid.')
  const box = await shareBox(), iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  const shareEnc = Buffer.from(iv).toString('base64') + '.' + Buffer.from(await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, box, Buffer.from(body.share as string, 'base64'))).toString('base64')
  const row = JSON.stringify({ iv: blob.iv, ct: blob.ct })
  await sql()`INSERT INTO msg_pin4 (user_id, salt, auth_hash, share_enc, blob, fails) VALUES (${userId}, ${body.salt as string}, ${await sha(body.auth as string)}, ${shareEnc}, ${row}::jsonb, 0)
    ON CONFLICT (user_id) DO UPDATE SET salt = EXCLUDED.salt, auth_hash = EXCLUDED.auth_hash, share_enc = EXCLUDED.share_enc, blob = EXCLUDED.blob, fails = 0, updated_at = now()`
}
export async function pin4Open(userId: number, body: Record<string, unknown>) {
  const db = sql()
  const r = (await db`SELECT * FROM msg_pin4 WHERE user_id = ${userId}`)[0]
  if (!r) throw new MsgError(404, 'No PIN is set up.')
  if (num(r.fails) >= PIN4_TRIES) throw new MsgError(423, 'The PIN is turned off after too many wrong tries. Use your fingerprint, face or recovery key, or start fresh.')
  if (!b64(body.auth, 60)) throw new MsgError(400, 'That is not valid.')
  // Count the try first, so parallel guesses can't get past the limit.
  const up = await db`UPDATE msg_pin4 SET fails = fails + 1 WHERE user_id = ${userId} AND fails < ${PIN4_TRIES} RETURNING fails`
  if (!up.length) throw new MsgError(423, 'The PIN is turned off after too many wrong tries.')
  if (await sha(body.auth as string) !== r.auth_hash) {
    const left = Math.max(0, PIN4_TRIES - num(up[0].fails))
    throw new MsgError(403, left ? `That PIN is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'The PIN is now turned off after too many wrong tries.')
  }
  await db`UPDATE msg_pin4 SET fails = 0 WHERE user_id = ${userId}`
  const [ivB, ctB] = (r.share_enc as string).split('.')
  const share = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(ivB, 'base64') }, await shareBox(), Buffer.from(ctB, 'base64'))
  return { share: Buffer.from(share).toString('base64'), blob: r.blob }
}
export async function pin4Remove(userId: number) { await sql()`DELETE FROM msg_pin4 WHERE user_id = ${userId}` }

// Public keys by (user, fp) pairs, for checking signatures on older messages and key wraps.
export async function pubkeys(pairs: { user: number; fp: string }[]) {
  const list = pairs.filter(p => Number.isInteger(p.user) && isFp(p.fp)).slice(0, 200)
  if (!list.length) return []
  const rows = await sql()`SELECT p.user_id, p.fp, p.ecdh, p.ecdsa FROM msg_pubkeys p JOIN jsonb_to_recordset(${JSON.stringify(list.map(p => ({ uid: p.user, fp: p.fp })))}::jsonb) AS q(uid int, fp text) ON q.uid = p.user_id AND q.fp = p.fp`
  return rows.map(r => ({ user: num(r.user_id), fp: r.fp as string, pub: { ecdh: r.ecdh, ecdsa: r.ecdsa } }))
}

// People to start a chat with: by name (or an exact email), only accounts that have set up Messages. No emails shown.
export async function searchUsers(me: number, q: string) {
  const term = q.trim().slice(0, 60)
  if (term.length < 2) return []
  const like = `%${term.replace(/[%_\\]/g, m => `\\${m}`)}%`
  const rows = await sql()`SELECT u.id, u.name, u.avatar_url, k.fp, p.ecdh, p.ecdsa FROM app_users u
    JOIN msg_keys k ON k.user_id = u.id JOIN msg_pubkeys p ON p.user_id = k.user_id AND p.fp = k.fp
    WHERE u.status = 'active' AND u.id <> ${me} AND u.id NOT IN (SELECT user_id FROM msg_bans)
      AND (u.name ILIKE ${like} OR lower(u.email) = ${term.toLowerCase()})
    ORDER BY u.name LIMIT 20`
  return rows.map(r => ({ id: num(r.id), name: r.name as string, avatarUrl: (r.avatar_url as string) ?? null, fp: r.fp as string, pub: { ecdh: r.ecdh, ecdsa: r.ecdsa } }))
}

// Friends: every active account on the site is in everyone's list by default. Unfriending takes someone off your
// own list (you can add them back any time); blocking stops direct messages both ways.
export async function friends(me: number) {
  const rows = await sql()`SELECT u.id, u.name, u.avatar_url, k.fp, p.ecdh, p.ecdsa, pr.prefs->>'status' AS status,
      EXISTS (SELECT 1 FROM msg_unfriends f WHERE f.user_id = ${me} AND f.other_id = u.id) AS removed,
      (ps.seen_at > now() - interval '2 minutes' AND coalesce((pr.prefs->>'online')::boolean, true)) AS online,
      CASE WHEN coalesce((pr.prefs->>'online')::boolean, true) THEN ps.seen_at END AS last_seen
    FROM app_users u LEFT JOIN msg_keys k ON k.user_id = u.id LEFT JOIN msg_pubkeys p ON p.user_id = k.user_id AND p.fp = k.fp LEFT JOIN msg_prefs pr ON pr.user_id = u.id
    LEFT JOIN msg_presence ps ON ps.user_id = u.id
    WHERE u.status = 'active' AND u.id <> ${me} AND u.id NOT IN (SELECT user_id FROM msg_bans)
    ORDER BY lower(u.name) LIMIT 1000`
  return rows.map(r => ({ id: num(r.id), name: r.name as string, avatarUrl: (r.avatar_url as string) ?? null, removed: !!r.removed, fp: (r.fp as string) ?? null, pub: r.ecdh ? { ecdh: r.ecdh, ecdsa: r.ecdsa } : null, status: (r.status as string) ?? '', online: !!r.online, lastSeen: iso(r.last_seen) }))
}
export async function setFriend(me: number, other: number, friend: boolean) {
  if (!Number.isInteger(other) || other === me) throw new MsgError(400, 'Pick someone else.')
  if (friend) await sql()`DELETE FROM msg_unfriends WHERE user_id = ${me} AND other_id = ${other}`
  else await sql()`INSERT INTO msg_unfriends (user_id, other_id) VALUES (${me}, ${other}) ON CONFLICT DO NOTHING`
}

export async function blockedBetween(a: number, b: number) {
  const rows = await sql()`SELECT blocker_id FROM msg_blocks WHERE (blocker_id = ${a} AND blocked_id = ${b}) OR (blocker_id = ${b} AND blocked_id = ${a})`
  return rows.map(r => num(r.blocker_id))
}
export async function setBlock(me: number, other: number, block: boolean) {
  if (!Number.isInteger(other) || other === me) throw new MsgError(400, 'Pick someone else.')
  if (block) await sql()`INSERT INTO msg_blocks (blocker_id, blocked_id) VALUES (${me}, ${other}) ON CONFLICT DO NOTHING`
  else await sql()`DELETE FROM msg_blocks WHERE blocker_id = ${me} AND blocked_id = ${other}`
}

// ---------- conversations ----------
export async function membership(convId: string, userId: number) {
  if (!validId(convId)) throw new MsgError(404, 'That chat was not found.')
  const rows = await sql()`SELECT m.*, c.type, c.key_version, c.members_version, c.rotate_needed, c.last_message_id FROM msg_members m JOIN msg_conversations c ON c.id = m.conv_id WHERE m.conv_id = ${convId} AND m.user_id = ${userId}`
  if (!rows.length) throw new MsgError(404, 'That chat was not found.')
  const r = rows[0]
  return { role: r.role as string, active: !r.left_at, joinId: num(r.join_message_id), leftId: r.left_message_id == null ? null : num(r.left_message_id), type: r.type as string, keyVersion: num(r.key_version), membersVersion: num(r.members_version), rotateNeeded: !!r.rotate_needed }
}
export const activeMembers = async (convId: string) => (await sql()`SELECT user_id FROM msg_members WHERE conv_id = ${convId} AND left_at IS NULL`).map(r => num(r.user_id))

async function rateCheck(what: 'send' | 'file' | 'chat', userId: number) {
  const db = sql()
  const n = what === 'send' ? num((await db`SELECT count(*) AS n FROM msg_messages WHERE sender_id = ${userId} AND created_at > now() - interval '1 minute'`)[0].n)
    : what === 'file' ? num((await db`SELECT (SELECT count(*) FROM msg_files WHERE uploader_id = ${userId} AND created_at > now() - interval '1 hour') + (SELECT count(*) FROM msg_uploads WHERE uploader_id = ${userId} AND created_at > now() - interval '1 hour') AS n`)[0].n)
      : num((await db`SELECT count(*) AS n FROM msg_conversations WHERE created_by = ${userId} AND created_at > now() - interval '1 hour'`)[0].n)
  const limit = what === 'send' ? SEND_PER_MINUTE : what === 'file' ? FILES_PER_HOUR : CHATS_PER_HOUR
  if (n >= limit) throw new MsgError(429, what === 'send' ? 'Slow down a little, then send again.' : 'Too many in a short time. Try again later.')
}

// Starts a chat. The browser made the id, the first key and its wraps (one per member, made by me).
export async function createConversation(me: User, body: Record<string, unknown>) {
  const id = body.id, type = body.type
  if (!validId(id) || (type !== 'direct' && type !== 'group')) throw new MsgError(400, 'That chat is not valid.')
  const memberIds = Array.from(new Set((Array.isArray(body.memberIds) ? body.memberIds : []).filter(n => Number.isInteger(n) && n !== me.id) as number[]))
  if (type === 'direct' && memberIds.length !== 1) throw new MsgError(400, 'A direct chat is between two people.')
  if (type === 'group' && (memberIds.length < 1 || memberIds.length > MAX_GROUP - 1)) throw new MsgError(400, `A group has 2 to ${MAX_GROUP} people.`)
  const everyone = [me.id, ...memberIds]
  const wraps = (Array.isArray(body.wraps) ? body.wraps : []) as { userId: number; wrap: Record<string, unknown> }[]
  if (type === 'group' && !sealedOk(body.encMeta, MAX_META)) throw new MsgError(400, 'Give the group a name.')
  const db = sql()
  const active = await db`SELECT u.id, (k.user_id IS NOT NULL) AS keyed FROM app_users u LEFT JOIN msg_keys k ON k.user_id = u.id WHERE u.id = ANY(${everyone}) AND u.status = 'active' AND u.id NOT IN (SELECT user_id FROM msg_bans)`
  if (active.length !== everyone.length) throw new MsgError(400, 'Someone in this chat can’t be messaged.')
  const keyed = active.filter(r => r.keyed).map(r => num(r.id))
  // A chat (direct or group) can include people who haven't turned ALPHA 12 on yet: the key is wrapped for them
  // once they do (see fillWraps), so they read everything from when they were added.
  if (!keyed.includes(me.id)) throw new MsgError(400, 'Someone in this chat has not set up ALPHA 12 yet.')
  const wrapUsers = new Set(wraps.map(w => w.userId))
  if (wraps.length !== keyed.length || !keyed.every(u => wrapUsers.has(u)) || !wraps.every(w => wrapOk(w.wrap) && w.wrap.by === me.id)) throw new MsgError(400, 'The chat keys are missing or not valid.')
  let directKey: string | null = null
  if (type === 'direct') {
    const other = memberIds[0]
    if ((await blockedBetween(me.id, other)).length) throw new MsgError(403, 'You can’t message this person.')
    directKey = `${Math.min(me.id, other)}:${Math.max(me.id, other)}`
    const found = await db`SELECT id FROM msg_conversations WHERE direct_key = ${directKey}`
    if (found.length) return { id: found[0].id as string, existing: true }
  }
  await rateCheck('chat', me.id)
  const meta = type === 'group' ? JSON.stringify({ iv: (body.encMeta as Record<string, string>).iv, ct: (body.encMeta as Record<string, string>).ct }) : null
  const rows = JSON.stringify(wraps.map(w => ({ user_id: w.userId, wrap: cleanWrap(w.wrap) })))
  const members = JSON.stringify(everyone.map(u => ({ user_id: u, role: type === 'group' && u === me.id ? 'admin' : 'member' })))
  try {
    await db.transaction([
      db`INSERT INTO msg_conversations (id, type, created_by, direct_key, enc_meta, meta_version) VALUES (${id}, ${type}, ${me.id}, ${directKey}, ${meta}::jsonb, ${meta ? 1 : null})`,
      db`INSERT INTO msg_members (conv_id, user_id, role) SELECT ${id}, m.user_id, m.role FROM jsonb_to_recordset(${members}::jsonb) AS m(user_id int, role text)`,
      db`INSERT INTO msg_wraps (conv_id, version, user_id, wrap) SELECT ${id}, 1, w.user_id, w.wrap FROM jsonb_to_recordset(${rows}::jsonb) AS w(user_id int, wrap jsonb)`,
      db`INSERT INTO msg_messages (conv_id, sender_id, kind, system) VALUES (${id}, ${me.id}, 'system', ${JSON.stringify({ e: 'created' })}::jsonb)`,
    ])
  } catch (error) {
    if (directKey) { const found = await db`SELECT id FROM msg_conversations WHERE direct_key = ${directKey}`; if (found.length) return { id: found[0].id as string, existing: true } }
    throw error
  }
  await touch(id)
  return { id, existing: false }
}

export async function touch(convId: string) {
  await sql()`UPDATE msg_conversations SET last_message_id = COALESCE((SELECT max(id) FROM msg_messages WHERE conv_id = ${convId}), 0), last_message_at = now() WHERE id = ${convId}`
  later(() => note(convId, { k: 'msg', c: convId }))
}

type MemberRow = { id: number; name: string; avatarUrl: string | null; role: string; active: boolean; lastReadId: number; typing: boolean; fp: string | null; pub: unknown; status: string; online?: boolean; lastSeen?: string | null }
async function membersOf(convIds: string[], viewer = 0) {
  if (!convIds.length) return new Map<string, MemberRow[]>()
  const rows = await sql()`SELECT m.conv_id, m.user_id, m.role, m.left_at, m.last_read_id, (m.typing_at > now() - interval '6 seconds') AS typing,
      u.name, u.avatar_url, k.fp, p.ecdh, p.ecdsa, pr.prefs, (ps.seen_at > now() - interval '2 minutes') AS online, ps.seen_at
    FROM msg_members m JOIN app_users u ON u.id = m.user_id LEFT JOIN msg_keys k ON k.user_id = m.user_id LEFT JOIN msg_pubkeys p ON p.user_id = k.user_id AND p.fp = k.fp
    LEFT JOIN msg_prefs pr ON pr.user_id = m.user_id LEFT JOIN msg_presence ps ON ps.user_id = m.user_id
    WHERE m.conv_id = ANY(${convIds}) ORDER BY m.joined_at`
  const map = new Map<string, MemberRow[]>()
  for (const r of rows) {
    const list = map.get(r.conv_id as string) ?? []
    const pf = (r.prefs ?? {}) as Prefs
    // read receipts and typing turned off: others don't see them (the person still sees their own)
    const hide = num(r.user_id) !== viewer
    list.push({ id: num(r.user_id), name: r.name as string, avatarUrl: (r.avatar_url as string) ?? null, role: r.role as string, active: !r.left_at, lastReadId: hide && pf.receipts === false ? 0 : num(r.last_read_id), typing: !!r.typing && !r.left_at && !(hide && pf.typing === false), fp: (r.fp as string) ?? null, pub: r.ecdh ? { ecdh: r.ecdh, ecdsa: r.ecdsa } : null, status: typeof pf.status === 'string' ? pf.status : '', online: !!r.online && !r.left_at && !(hide && pf.online === false), lastSeen: pf.online === false ? null : iso(r.seen_at) })
    map.set(r.conv_id as string, list)
  }
  return map
}

// Everything the chat list needs, polled every few seconds: chats, members, unread counts, read marks, typing,
// the last message (still encrypted) and my key wraps for the versions needed to show it.
export async function state(me: number) {
  const db = sql()
  const [convs, blocks] = await Promise.all([db`SELECT c.*, m.role AS my_role, m.left_at, m.left_message_id, m.join_message_id, m.last_read_id,
      (SELECT count(*) FROM msg_messages x WHERE x.conv_id = c.id AND x.kind = 'msg' AND x.ct IS NOT NULL AND x.sender_id <> ${me} AND x.id > m.last_read_id AND x.id > m.join_message_id AND (m.left_message_id IS NULL OR x.id <= m.left_message_id)) AS unread
    FROM msg_members m JOIN msg_conversations c ON c.id = m.conv_id WHERE m.user_id = ${me} ORDER BY c.last_message_at DESC NULLS LAST LIMIT 300`,
    db`SELECT blocked_id FROM msg_blocks WHERE blocker_id = ${me}`, touchPresence(me).catch(() => {})])
  const ids = convs.map(c => c.id as string)
  const openIds = convs.filter(c => !c.left_at).map(c => c.id as string)
  const none: Record<string, unknown>[] = []
  const [members, last, wraps, missing] = await Promise.all([membersOf(ids, me), ids.length ? db`SELECT DISTINCT ON (x.conv_id) x.id, x.conv_id, x.sender_id, x.sender_fp, x.key_version, x.kind, x.iv, x.ct, x.sig, x.system, x.created_at
    FROM msg_messages x JOIN msg_members m ON m.conv_id = x.conv_id AND m.user_id = ${me}
    WHERE x.conv_id = ANY(${ids}) AND x.kind IN ('msg', 'system') AND x.id > m.join_message_id AND (m.left_message_id IS NULL OR x.id <= m.left_message_id)
    ORDER BY x.conv_id, x.id DESC` : none,
  ids.length ? db`SELECT conv_id, version, wrap FROM msg_wraps WHERE user_id = ${me} AND conv_id = ANY(${ids})` : none,
  // Direct chats where the other person turned ALPHA 12 on after it started: the key versions I hold that they
  // don't, so my browser can wrap them (fillWraps). Only for direct chats, so nobody gets a group's older messages.
  // In a group, only versions after the one they joined at, so nobody gets messages from before they were added.
  openIds.length ? db`SELECT w.conv_id, w.version, w.wrap, m.user_id, k.fp
    FROM msg_wraps w JOIN msg_members m ON m.conv_id = w.conv_id AND m.user_id <> ${me} AND m.left_at IS NULL AND w.version > m.join_key_version
    JOIN msg_keys k ON k.user_id = m.user_id
    WHERE w.user_id = ${me} AND w.conv_id = ANY(${openIds})
      AND NOT EXISTS (SELECT 1 FROM msg_wraps o WHERE o.conv_id = w.conv_id AND o.version = w.version AND o.user_id = m.user_id)
    ORDER BY m.user_id, w.version LIMIT 400` : none])
  const lastBy = new Map(last.map(l => [l.conv_id as string, l]))
  const wrapsBy = new Map<string, Record<number, unknown>>()
  for (const w of wraps) { const m = wrapsBy.get(w.conv_id as string) ?? {}; m[num(w.version)] = w.wrap; wrapsBy.set(w.conv_id as string, m) }
  const missingBy = new Map<string, { userId: number; fp: string; versions: { version: number; wrap: unknown }[] }[]>()
  for (const r of missing) {
    const list = missingBy.get(r.conv_id as string) ?? []
    let e = list.find(x => x.userId === num(r.user_id))
    if (!e) { e = { userId: num(r.user_id), fp: r.fp as string, versions: [] }; list.push(e) }
    e.versions.push({ version: num(r.version), wrap: r.wrap }); missingBy.set(r.conv_id as string, list)
  }
  return {
    blocked: blocks.map(b => num(b.blocked_id)),
    conversations: convs.map(c => {
      const l = lastBy.get(c.id as string)
      const mine = wrapsBy.get(c.id as string) ?? {}
      const need = new Set([num(c.key_version), num(c.meta_version), num(l?.key_version)].filter(Boolean))
      return {
        id: c.id as string, type: c.type as string, keyVersion: num(c.key_version), membersVersion: num(c.members_version), rotateNeeded: !!c.rotate_needed,
        encMeta: c.enc_meta ?? null, metaVersion: c.meta_version == null ? null : num(c.meta_version),
        lastMessageAt: iso(c.last_message_at) ?? iso(c.created_at), lastMessageId: num(c.last_message_id), myRole: c.my_role as string, left: !!c.left_at,
        lastReadId: num(c.last_read_id), unread: num(c.unread), members: members.get(c.id as string) ?? [],
        last: l ? toMessage(l) : null,
        wraps: Object.fromEntries(Object.entries(mine).filter(([v]) => need.has(Number(v)))),
        missingWraps: missingBy.get(c.id as string) ?? null,
      }
    }),
  }
}

const toMessage = (r: Record<string, unknown>) => ({ id: num(r.id), sender: num(r.sender_id), senderFp: (r.sender_fp as string) ?? null, keyVersion: r.key_version == null ? null : num(r.key_version), kind: r.kind as string, iv: (r.iv as string) ?? null, ct: (r.ct as string) ?? null, sig: (r.sig as string) ?? null, system: r.system ?? null, at: iso(r.created_at) })

// "Online": seen on the site in the last 2 minutes (the chat popup checks in on every page). Written at most every
// 30 seconds per person. People who turn off "Show when I'm online" never show as online to others.
export async function touchPresence(me: number) {
  await sql()`INSERT INTO msg_presence (user_id) VALUES (${me}) ON CONFLICT (user_id) DO UPDATE SET seen_at = now() WHERE msg_presence.seen_at < now() - interval '30 seconds'`
}

export async function unreadTotal(me: number) {
  const rows = await sql()`SELECT count(*) AS n FROM msg_members m JOIN msg_messages x ON x.conv_id = m.conv_id
    WHERE m.user_id = ${me} AND x.kind = 'msg' AND x.ct IS NOT NULL AND x.sender_id <> ${me} AND x.id > m.last_read_id AND x.id > m.join_message_id AND (m.left_message_id IS NULL OR x.id <= m.left_message_id)`
  return num(rows[0]?.n)
}

// One chat's details: members with their current public keys (for new wraps and safety codes).
export async function conversation(me: number, convId: string) {
  const m = await membership(convId, me)
  const c = (await sql()`SELECT * FROM msg_conversations WHERE id = ${convId}`)[0]
  const members = (await membersOf([convId], me)).get(convId) ?? []
  return { id: convId, type: c.type as string, keyVersion: num(c.key_version), membersVersion: num(c.members_version), rotateNeeded: !!c.rotate_needed, encMeta: c.enc_meta ?? null, metaVersion: c.meta_version == null ? null : num(c.meta_version), myRole: m.role, left: !m.active, members }
}

// Messages I can see: after I joined, and up to when I left. Newest 60 by default; `before` pages back, `after` polls.
export async function messages(me: number, convId: string, opts: { after?: number; before?: number; n?: number }) {
  if (!validId(convId)) throw new MsgError(404, 'That chat was not found.')
  const db = sql(), limit = Math.min(200, Math.max(1, opts.n ?? 60)), high = opts.before ? opts.before : Number.MAX_SAFE_INTEGER
  const [, rows, mine, pinned] = await Promise.all([
    membership(convId, me), // throws when it is not my chat
    opts.after != null
      ? db`SELECT x.* FROM msg_messages x JOIN msg_members m ON m.conv_id = x.conv_id AND m.user_id = ${me} WHERE x.conv_id = ${convId} AND x.id > ${opts.after}
          AND x.id > m.join_message_id AND (m.left_message_id IS NULL OR x.id <= m.left_message_id) ORDER BY x.id LIMIT 300`
      : db`SELECT x.* FROM msg_messages x JOIN msg_members m ON m.conv_id = x.conv_id AND m.user_id = ${me} WHERE x.conv_id = ${convId} AND x.id < ${high}
          AND x.id > m.join_message_id AND (m.left_message_id IS NULL OR x.id <= m.left_message_id) ORDER BY x.id DESC LIMIT ${limit}`.then(r => r.reverse()),
    db`SELECT version, wrap FROM msg_wraps WHERE conv_id = ${convId} AND user_id = ${me}`,
    opts.after == null && !opts.before ? pins(me, convId) : null,
  ])
  const used = new Set([...rows, ...(pinned ?? []).map(p => ({ key_version: p.keyVersion }))].map(r => r.key_version).filter(v => v != null).map(num))
  return { messages: rows.map(toMessage), wraps: Object.fromEntries(mine.filter(w => used.has(num(w.version))).map(w => [num(w.version), w.wrap])), more: opts.after == null ? rows.length === limit : rows.length === 300, ...(pinned ? { pins: pinned } : {}) }
}

// Pinned messages (the server knows which ones, not what they say). Anyone in the chat can pin and unpin.
export async function pins(me: number, convId: string) {
  const rows = await sql()`SELECT x.* FROM msg_pins p JOIN msg_messages x ON x.id = p.message_id JOIN msg_members m ON m.conv_id = p.conv_id AND m.user_id = ${me}
    WHERE p.conv_id = ${convId} AND x.ct IS NOT NULL AND x.id > m.join_message_id AND (m.left_message_id IS NULL OR x.id <= m.left_message_id) ORDER BY p.at DESC LIMIT 30`
  return rows.map(toMessage)
}
export async function setPin(me: User, convId: string, messageId: unknown, on: boolean) {
  const m = await membership(convId, me.id)
  if (!m.active) throw new MsgError(403, 'You are no longer in this chat.')
  if (!Number.isInteger(messageId)) throw new MsgError(400, 'That message is not valid.')
  const db = sql(), id = messageId as number
  const done = on
    ? await db`INSERT INTO msg_pins (conv_id, message_id, by_id) SELECT conv_id, id, ${me.id} FROM msg_messages WHERE id = ${id} AND conv_id = ${convId} AND kind = 'msg' AND ct IS NOT NULL
        AND (SELECT count(*) FROM msg_pins WHERE conv_id = ${convId}) < 30 ON CONFLICT DO NOTHING RETURNING message_id`
    : await db`DELETE FROM msg_pins WHERE conv_id = ${convId} AND message_id = ${id} RETURNING message_id`
  if (!done.length) return
  await db`INSERT INTO msg_messages (conv_id, sender_id, kind, system) VALUES (${convId}, ${me.id}, 'system', ${JSON.stringify({ e: 'pin', on, target: id })}::jsonb)`
  await touch(convId)
}

// Delete for everyone: only my own message. Its text is wiped here for good (with the edits of it, which my browser
// names), and so is its file unless it was forwarded somewhere. The others' browsers get a note to drop their copy.
export async function deleteMessage(me: User, convId: string, body: Record<string, unknown>) {
  const m = await membership(convId, me.id)
  if (!m.active) throw new MsgError(403, 'You are no longer in this chat.')
  const id = body.messageId, edits = (Array.isArray(body.edits) ? body.edits : []).filter(Number.isInteger).slice(0, 200) as number[]
  if (!Number.isInteger(id)) throw new MsgError(400, 'That message is not valid.')
  const db = sql()
  const gone = await db`UPDATE msg_messages SET iv = NULL, ct = NULL, sig = NULL, system = '{"e":"deleted"}'::jsonb WHERE id = ${id as number} AND conv_id = ${convId} AND sender_id = ${me.id} AND kind = 'msg' AND ct IS NOT NULL RETURNING id`
  if (!gone.length) throw new MsgError(404, 'You can only delete your own messages.')
  await db.transaction([
    db`UPDATE msg_messages SET iv = NULL, ct = NULL, sig = NULL WHERE id = ANY(${edits}::bigint[]) AND conv_id = ${convId} AND sender_id = ${me.id} AND kind = 'meta'`,
    db`DELETE FROM msg_pins WHERE conv_id = ${convId} AND message_id = ${id as number}`,
    db`INSERT INTO msg_messages (conv_id, sender_id, kind, system) VALUES (${convId}, ${me.id}, 'meta', ${JSON.stringify({ e: 'del', target: id })}::jsonb)`,
  ])
  if (validId(body.fileId)) await dropFile(me.id, convId, body.fileId).catch(e => console.error('Deleting a file failed', e instanceof Error ? e.message : ''))
  later(() => note(convId, { k: 'msg', c: convId }))
}
async function dropFile(me: number, convId: string, fileId: string) {
  const f = (await sql()`DELETE FROM msg_files f WHERE f.id = ${fileId} AND f.conv_id = ${convId} AND f.uploader_id = ${me} AND NOT EXISTS (SELECT 1 FROM msg_file_links l WHERE l.file_id = f.id) RETURNING pathname, storage`)[0]
  if (!f) return
  if (f.storage === 'r2') await (await import('./r2')).removeObject(f.pathname as string)
  else await (await import('@vercel/blob')).del(f.pathname as string)
}
// Forwarding a file: the new chat may open the same stored file (its key travels inside the encrypted message).
export async function linkFile(me: number, fileId: string, convId: unknown) {
  await fileFor(me, fileId)
  if (!validId(convId) || !(await membership(convId, me)).active) throw new MsgError(403, 'You can’t send to this chat.')
  await sql()`INSERT INTO msg_file_links (file_id, conv_id, by_id) SELECT ${fileId}, ${convId}, ${me} WHERE NOT EXISTS (SELECT 1 FROM msg_files WHERE id = ${fileId} AND conv_id = ${convId}) ON CONFLICT DO NOTHING`
}

// Tell the browsers of everyone in a chat that something happened (lib/messages/live.ts).
export async function note(convId: string, n: Note, except = 0) { await poke((await activeMembers(convId)).filter(u => u !== except), n) }

export async function send(me: User, convId: string, body: Record<string, unknown>) {
  const kind = body.kind === 'meta' ? 'meta' : 'msg'
  if (!b64(body.iv, 40) || !b64(body.ct, MAX_CT) || !b64(body.sig, 200) || !isFp(body.senderFp)) throw new MsgError(400, 'That message is not valid.')
  const db = sql()
  const [m, keys, blocked] = await Promise.all([membership(convId, me.id), myKeys(me.id),
    db`SELECT 1 FROM msg_blocks b JOIN msg_members o ON o.conv_id = ${convId} AND o.user_id <> ${me.id} WHERE (b.blocker_id = ${me.id} AND b.blocked_id = o.user_id) OR (b.blocker_id = o.user_id AND b.blocked_id = ${me.id}) LIMIT 1`, rateCheck('send', me.id)])
  if (!m.active) throw new MsgError(403, 'You are no longer in this chat.')
  if (m.type === 'direct' && blocked.length) throw new MsgError(403, 'You can’t message this person.')
  if (m.rotateNeeded) throw new MsgError(409, 'rotate')
  if (body.keyVersion !== m.keyVersion) throw new MsgError(409, 'stale-key')
  if (!keys || keys.fp !== body.senderFp) throw new MsgError(409, 'stale-identity')
  // The key version is checked again inside the insert, so a message can't slip in with an old key during a rotation.
  const rows = await db`INSERT INTO msg_messages (conv_id, sender_id, sender_fp, key_version, kind, iv, ct, sig)
    SELECT ${convId}, ${me.id}, ${body.senderFp as string}, ${m.keyVersion}, ${kind}, ${body.iv as string}, ${body.ct as string}, ${body.sig as string}
    WHERE EXISTS (SELECT 1 FROM msg_conversations WHERE id = ${convId} AND key_version = ${m.keyVersion} AND NOT rotate_needed)
    RETURNING id, created_at`
  if (!rows.length) throw new MsgError(409, 'stale-key')
  const id = num(rows[0].id)
  if (kind === 'msg') {
    await db.transaction([
      db`UPDATE msg_conversations SET last_message_id = GREATEST(last_message_id, ${id}), last_message_at = now() WHERE id = ${convId}`,
      db`UPDATE msg_members SET last_read_id = GREATEST(last_read_id, ${id}), typing_at = NULL WHERE conv_id = ${convId} AND user_id = ${me.id}`,
    ])
    later(() => pushNewMessage(convId, me.id))
  }
  later(() => note(convId, { k: 'msg', c: convId, u: me.id }))
  return { id, at: iso(rows[0].created_at) }
}

// A new key version for the people in the chat now. Anyone in the chat who holds the current key may do it; the
// members and key version the browser saw must still be current, and there must be a wrap for every member.
export async function rotate(me: User, convId: string, body: Record<string, unknown>) {
  const m = await membership(convId, me.id)
  if (!m.active) throw new MsgError(403, 'You are no longer in this chat.')
  const from = body.fromVersion, mv = body.membersVersion
  if (from !== m.keyVersion || mv !== m.membersVersion) throw new MsgError(409, 'changed')
  const keys = await myKeys(me.id)
  const wraps = (Array.isArray(body.wraps) ? body.wraps : []) as { userId: number; wrap: Record<string, unknown> }[]
  const members = (await sql()`SELECT m.user_id FROM msg_members m JOIN msg_keys k ON k.user_id = m.user_id WHERE m.conv_id = ${convId} AND m.left_at IS NULL`).map(r => num(r.user_id))
  const set = new Set(wraps.map(w => w.userId))
  if (!keys || wraps.length !== members.length || !members.every(u => set.has(u)) || !wraps.every(w => wrapOk(w.wrap) && w.wrap.by === me.id && w.wrap.byFp === keys.fp)) throw new MsgError(400, 'The new chat keys are missing or not valid.')
  if (m.type === 'group' && !sealedOk(body.encMeta, MAX_META)) throw new MsgError(400, 'The group name is missing.')
  const meta = m.type === 'group' ? JSON.stringify({ iv: (body.encMeta as Record<string, string>).iv, ct: (body.encMeta as Record<string, string>).ct }) : null
  const rows = JSON.stringify(wraps.map(w => ({ user_id: w.userId, wrap: cleanWrap(w.wrap) })))
  const out = await sql()`WITH up AS (
      UPDATE msg_conversations SET key_version = key_version + 1, rotate_needed = false, enc_meta = COALESCE(${meta}::jsonb, enc_meta), meta_version = CASE WHEN ${meta}::jsonb IS NULL THEN meta_version ELSE key_version + 1 END
      WHERE id = ${convId} AND key_version = ${from as number} AND members_version = ${mv as number} RETURNING key_version)
    INSERT INTO msg_wraps (conv_id, version, user_id, wrap) SELECT ${convId}, up.key_version, w.user_id, w.wrap FROM up, jsonb_to_recordset(${rows}::jsonb) AS w(user_id int, wrap jsonb)
    RETURNING version`
  if (!out.length) throw new MsgError(409, 'changed')
  return { keyVersion: num(out[0].version) }
}

// Someone was added to a chat before they turned ALPHA 12 on: anyone in the chat who holds a key version wraps it
// for them once they have keys, so the messages that waited become readable. In a group only versions after the one
// they joined at.
export async function fillWraps(me: User, convId: string, body: Record<string, unknown>) {
  const m = await membership(convId, me.id)
  if (!m.active) throw new MsgError(403, 'You are no longer in this chat.')
  const keys = await myKeys(me.id)
  const target = body.userId
  const others = (await activeMembers(convId)).filter(u => u !== me.id)
  if (!keys || !Number.isInteger(target) || !others.includes(target as number)) throw new MsgError(400, 'That is not valid.')
  if (!(await myKeys(target as number))) throw new MsgError(400, 'They have not set up ALPHA 12 yet.')
  const list = (Array.isArray(body.wraps) ? body.wraps : []).slice(0, 200) as { version: number; wrap: Record<string, unknown> }[]
  if (!list.length || !list.every(w => Number.isInteger(w.version) && w.version >= 1 && w.version <= m.keyVersion && wrapOk(w.wrap) && w.wrap.by === me.id && w.wrap.byFp === keys.fp)) throw new MsgError(400, 'The chat keys are not valid.')
  const rows = JSON.stringify(list.map(w => ({ version: w.version, wrap: cleanWrap(w.wrap) })))
  const since = num((await sql()`SELECT join_key_version FROM msg_members WHERE conv_id = ${convId} AND user_id = ${target as number}`)[0]?.join_key_version)
  // only versions I hold myself, from after they joined, and never over a wrap that is already there
  await sql()`INSERT INTO msg_wraps (conv_id, version, user_id, wrap)
    SELECT ${convId}, w.version, ${target as number}, w.wrap FROM jsonb_to_recordset(${rows}::jsonb) AS w(version int, wrap jsonb)
    WHERE w.version > ${since} AND EXISTS (SELECT 1 FROM msg_wraps mine WHERE mine.conv_id = ${convId} AND mine.version = w.version AND mine.user_id = ${me.id})
    ON CONFLICT DO NOTHING`
}

// Group name and photo (encrypted with the current key). Group admins only.
export async function setMeta(me: User, convId: string, body: Record<string, unknown>) {
  const m = await membership(convId, me.id)
  if (m.type !== 'group' || !m.active || m.role !== 'admin') throw new MsgError(403, 'Only the group admin can change this.')
  if (!sealedOk(body.encMeta, MAX_META) || body.keyVersion !== m.keyVersion) throw new MsgError(409, 'changed')
  const meta = JSON.stringify({ iv: (body.encMeta as Record<string, string>).iv, ct: (body.encMeta as Record<string, string>).ct })
  const db = sql()
  const up = await db`UPDATE msg_conversations SET enc_meta = ${meta}::jsonb, meta_version = key_version WHERE id = ${convId} AND key_version = ${m.keyVersion} RETURNING id`
  if (!up.length) throw new MsgError(409, 'changed')
  await db`INSERT INTO msg_messages (conv_id, sender_id, kind, system) VALUES (${convId}, ${me.id}, 'system', ${JSON.stringify({ e: 'meta' })}::jsonb)`
  await touch(convId)
}

// Adding people: group admins only. They read messages from now on; the key changes before anyone sends again.
export async function addMembers(me: User, convId: string, ids: unknown) {
  const m = await membership(convId, me.id)
  if (m.type !== 'group' || !m.active || m.role !== 'admin') throw new MsgError(403, 'Only the group admin can add people.')
  const db = sql()
  const current = await activeMembers(convId)
  const add = Array.from(new Set((Array.isArray(ids) ? ids : []).filter(n => Number.isInteger(n) && !current.includes(n as number)) as number[]))
  if (!add.length) throw new MsgError(400, 'Pick someone to add.')
  if (current.length + add.length > MAX_GROUP) throw new MsgError(400, `A group has up to ${MAX_GROUP} people.`)
  // people who haven't turned ALPHA 12 on can be added too; they get the key once they do (fillWraps)
  const ok = await db`SELECT u.id FROM app_users u WHERE u.id = ANY(${add}) AND u.status = 'active' AND u.id NOT IN (SELECT user_id FROM msg_bans)`
  if (ok.length !== add.length) throw new MsgError(400, 'Someone you picked can’t be added.')
  const last = num((await db`SELECT COALESCE(max(id), 0) AS n FROM msg_messages WHERE conv_id = ${convId}`)[0].n)
  await db.transaction([
    db`INSERT INTO msg_members (conv_id, user_id, role, join_message_id, join_key_version) SELECT ${convId}, u, 'member', ${last}, ${m.keyVersion} FROM unnest(${add}::int[]) AS u
       ON CONFLICT (conv_id, user_id) DO UPDATE SET left_at = NULL, left_message_id = NULL, join_message_id = ${last}, join_key_version = ${m.keyVersion}, joined_at = now(), role = 'member', last_read_id = ${last}`,
    db`UPDATE msg_conversations SET members_version = members_version + 1, rotate_needed = true WHERE id = ${convId}`,
    db`INSERT INTO msg_messages (conv_id, sender_id, kind, system) VALUES (${convId}, ${me.id}, 'system', ${JSON.stringify({ e: 'added', users: add })}::jsonb)`,
  ])
  await touch(convId)
}

// Removing someone (group admin) or leaving (anyone). They keep the messages up to now; new ones use a new key.
export async function removeMember(me: User, convId: string, userId: number) {
  const m = await membership(convId, me.id)
  if (m.type !== 'group') throw new MsgError(400, 'You can block someone instead of leaving a direct chat.')
  if (!m.active) throw new MsgError(403, 'You are no longer in this chat.')
  const self = userId === me.id
  if (!self && m.role !== 'admin') throw new MsgError(403, 'Only the group admin can remove people.')
  const db = sql()
  const current = await activeMembers(convId)
  if (!current.includes(userId)) throw new MsgError(404, 'That person is not in this group.')
  const event = db`INSERT INTO msg_messages (conv_id, sender_id, kind, system) VALUES (${convId}, ${me.id}, 'system', ${JSON.stringify(self ? { e: 'left' } : { e: 'removed', users: [userId] })}::jsonb) RETURNING id`
  const lastId = num((await event)[0].id)
  await db.transaction([
    db`UPDATE msg_members SET left_at = now(), left_message_id = ${lastId}, typing_at = NULL, role = 'member' WHERE conv_id = ${convId} AND user_id = ${userId}`,
    db`UPDATE msg_conversations SET members_version = members_version + 1, rotate_needed = true WHERE id = ${convId}`,
  ])
  // If the last admin left, the longest-standing member becomes admin.
  await db`UPDATE msg_members SET role = 'admin' WHERE conv_id = ${convId} AND left_at IS NULL AND NOT EXISTS (SELECT 1 FROM msg_members WHERE conv_id = ${convId} AND left_at IS NULL AND role = 'admin')
    AND user_id = (SELECT user_id FROM msg_members WHERE conv_id = ${convId} AND left_at IS NULL ORDER BY joined_at LIMIT 1)`
  await touch(convId)
}

export async function markRead(me: number, convId: string, body: Record<string, unknown>) {
  const m = await membership(convId, me)
  if (!m.active) return
  const db = sql()
  if (Number.isInteger(body.lastId)) {
    const [r, p] = await Promise.all([db`UPDATE msg_members SET last_read_id = GREATEST(last_read_id, LEAST(${body.lastId as number}, (SELECT last_message_id FROM msg_conversations WHERE id = ${convId}))) WHERE conv_id = ${convId} AND user_id = ${me} RETURNING last_read_id`,
      db`SELECT 1 FROM msg_prefs WHERE user_id = ${me} AND (prefs->>'receipts')::boolean = false`])
    // with seen ticks off, only my own other tabs hear about it
    const n: Note = { k: 'read', c: convId, u: me, id: num(r[0]?.last_read_id) }
    later(() => p.length ? poke([me], n) : note(convId, n))
  }
  if (body.typing === true) { await db`UPDATE msg_members SET typing_at = now() WHERE conv_id = ${convId} AND user_id = ${me}`; later(() => note(convId, { k: 'typing', c: convId, u: me }, me)) }
  if (body.typing === false) await db`UPDATE msg_members SET typing_at = NULL WHERE conv_id = ${convId} AND user_id = ${me}`
}

// ---------- files ----------
export async function canUpload(me: number, convId: string) {
  const m = await membership(convId, me)
  if (!m.active) throw new MsgError(403, 'You are no longer in this chat.')
  await rateCheck('file', me)
}
export async function registerFile(me: number, body: Record<string, unknown>) {
  const convId = body.convId as string, pathname = body.pathname, size = body.size
  await canUpload(me, convId)
  if (typeof pathname !== 'string' || !pathname.startsWith(`msg/${convId}/`) || pathname.length > 200 || !Number.isInteger(size) || (size as number) <= 0 || (size as number) > MAX_FILE + 64) throw new MsgError(400, 'That file is not valid.')
  const { head } = await import('@vercel/blob')
  const info = await head(pathname).catch(() => null)
  if (!info || info.size !== size) throw new MsgError(400, 'The upload did not finish. Try again.')
  const id = globalThis.crypto.randomUUID()
  await sql()`INSERT INTO msg_files (id, conv_id, uploader_id, pathname, size) VALUES (${id}, ${convId}, ${me}, ${pathname}, ${size as number})`
  return { id }
}
export async function fileFor(me: number, fileId: string) {
  if (!validId(fileId)) throw new MsgError(404, 'That file was not found.')
  const rows = await sql()`SELECT f.pathname, f.size, f.storage FROM msg_files f WHERE f.id = ${fileId} AND EXISTS (SELECT 1 FROM msg_members m WHERE m.user_id = ${me} AND (m.conv_id = f.conv_id OR m.conv_id IN (SELECT l.conv_id FROM msg_file_links l WHERE l.file_id = f.id)))`
  if (!rows.length) throw new MsgError(404, 'That file was deleted.')
  return { pathname: rows[0].pathname as string, size: num(rows[0].size), storage: rows[0].storage as string }
}

// ---------- big files on Cloudflare R2 ----------
// The browser asks for signed upload addresses (one per encrypted piece), uploads straight to R2, then finishes here.
export async function r2Start(me: number, body: Record<string, unknown>) {
  const { r2Ready, startUpload, checkR2, R2_MAX, CHUNK } = await import('./r2')
  if (!r2Ready() || !(await checkR2('https://bappi.online')).keys) throw new MsgError(503, 'Large files are not set up yet.')
  const convId = body.convId as string, size = body.size
  await canUpload(me, convId)
  if (!Number.isInteger(size) || (size as number) <= 0 || (size as number) > R2_MAX) throw new MsgError(400, 'Files can be up to 2 GB.')
  const parts = Math.max(1, Math.ceil((size as number) / CHUNK))
  const id = globalThis.crypto.randomUUID()
  const key = `msg/${convId}/${id}.bin`
  const { uploadId, urls } = await startUpload(key, parts)
  await sql()`INSERT INTO msg_uploads (id, conv_id, uploader_id, key, upload_id, size, parts) VALUES (${id}, ${convId}, ${me}, ${key}, ${uploadId}, ${size as number}, ${parts})`
  return { uploadId: id, urls, chunk: CHUNK, parts }
}
export async function r2Finish(me: number, body: Record<string, unknown>) {
  const { finishUpload, abortUpload } = await import('./r2')
  const id = body.uploadId
  if (!validId(id)) throw new MsgError(400, 'That upload is not valid.')
  const rows = await sql()`SELECT * FROM msg_uploads WHERE id = ${id} AND uploader_id = ${me}`
  if (!rows.length) throw new MsgError(404, 'That upload was not found.')
  const u = rows[0]
  if (body.abort) { await abortUpload(u.key as string, u.upload_id as string); await sql()`DELETE FROM msg_uploads WHERE id = ${id}`; return { ok: true } }
  const parts = (Array.isArray(body.parts) ? body.parts : []) as { n: number; etag: string }[]
  if (parts.length !== num(u.parts) || !parts.every((p, i) => p.n === i + 1 && typeof p.etag === 'string' && p.etag.length < 100)) throw new MsgError(400, 'Some parts of the file are missing.')
  const stored = await finishUpload(u.key as string, u.upload_id as string, parts)
  if (stored !== num(u.size) + 16 * num(u.parts)) throw new MsgError(400, 'The upload did not finish. Try again.')
  await sql()`INSERT INTO msg_files (id, conv_id, uploader_id, pathname, size, storage) VALUES (${id}, ${u.conv_id as string}, ${me}, ${u.key as string}, ${stored}, 'r2')`
  await sql()`DELETE FROM msg_uploads WHERE id = ${id}`
  return { id }
}

// ---------- reports and admin ----------
// A report holds only what the reporter chose to share (they decrypted it themselves); admins can't read chats.
export async function report(me: number, body: Record<string, unknown>) {
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 1000) : ''
  if (!reason) throw new MsgError(400, 'Say what happened.')
  const reported = Number.isInteger(body.userId) ? body.userId as number : null
  const convId = validId(body.convId) ? body.convId : null
  if (convId) await membership(convId, me)
  const shared = (Array.isArray(body.shared) ? body.shared : []).slice(0, 30).map(s => {
    const x = s as Record<string, unknown>
    return { id: Number(x.id) || 0, sender: String(x.sender ?? '').slice(0, 100), at: String(x.at ?? '').slice(0, 40), text: String(x.text ?? '').slice(0, 2000) }
  })
  await sql()`INSERT INTO msg_reports (reporter_id, reported_id, conv_id, reason, shared) VALUES (${me}, ${reported}, ${convId}, ${reason}, ${JSON.stringify(shared)}::jsonb)`
}

export async function adminOverview() {
  const db = sql()
  const [users, chats, msgs, files, reports, bans] = await Promise.all([
    db`SELECT count(*) AS n FROM msg_keys`,
    db`SELECT count(*) FILTER (WHERE type = 'direct') AS direct, count(*) FILTER (WHERE type = 'group') AS groups FROM msg_conversations`,
    db`SELECT count(*) AS n, count(*) FILTER (WHERE created_at > now() - interval '1 day') AS day FROM msg_messages WHERE kind = 'msg'`,
    db`SELECT count(*) AS n, COALESCE(sum(size), 0) AS bytes FROM msg_files`,
    db`SELECT r.*, a.name AS reporter_name, b.name AS reported_name FROM msg_reports r LEFT JOIN app_users a ON a.id = r.reporter_id LEFT JOIN app_users b ON b.id = r.reported_id ORDER BY r.status = 'open' DESC, r.created_at DESC LIMIT 100`,
    db`SELECT x.user_id, x.reason, x.at, u.name FROM msg_bans x LEFT JOIN app_users u ON u.id = x.user_id ORDER BY x.at DESC`,
  ])
  return {
    users: num(users[0].n), direct: num(chats[0].direct), groups: num(chats[0].groups), messages: num(msgs[0].n), messagesToday: num(msgs[0].day), files: num(files[0].n), bytes: num(files[0].bytes),
    reports: reports.map(r => ({ id: num(r.id), reporter: { id: num(r.reporter_id), name: r.reporter_name ?? '' }, reported: r.reported_id ? { id: num(r.reported_id), name: r.reported_name ?? '' } : null, reason: r.reason, shared: r.shared, status: r.status, at: iso(r.created_at) })),
    bans: bans.map(b => ({ id: num(b.user_id), name: b.name ?? '', reason: b.reason ?? '', at: iso(b.at) })),
  }
}
export async function adminAction(admin: User, body: Record<string, unknown>) {
  const db = sql()
  const userId = Number.isInteger(body.userId) ? body.userId as number : null
  if (body.action === 'ban' && userId) {
    if (userId === admin.id) throw new MsgError(400, 'You can’t turn off your own Messages.')
    await db`INSERT INTO msg_bans (user_id, by_id, reason) VALUES (${userId}, ${admin.id}, ${String(body.reason ?? '').slice(0, 300)}) ON CONFLICT (user_id) DO UPDATE SET reason = EXCLUDED.reason, at = now(), by_id = EXCLUDED.by_id`
  } else if (body.action === 'unban' && userId) {
    await db`DELETE FROM msg_bans WHERE user_id = ${userId}`
  } else if ((body.action === 'resolve' || body.action === 'reopen') && Number.isInteger(body.reportId)) {
    await db`UPDATE msg_reports SET status = ${body.action === 'resolve' ? 'resolved' : 'open'} WHERE id = ${body.reportId as number}`
  } else throw new MsgError(400, 'Unknown action.')
}

// ---------- settings ----------
// Personal settings (not secret: whether sound is on, the bubble colour, the popup side…) and a short status line
// that friends see. Per-chat settings (mute, pin, archive, nickname, colour, quick emoji) are only for the person who
// set them. Messages themselves stay encrypted; none of this touches them.
export type Prefs = { status?: string; sound?: boolean; notify?: boolean; receipts?: boolean; typing?: boolean; online?: boolean; color?: string; font?: string; popup?: boolean; side?: string; enter?: boolean }
export type ChatPrefs = { muted?: boolean; pinned?: boolean; archived?: boolean; nickname?: string; color?: string; emoji?: string }
const COLORS = ['peach', 'pink', 'purple', 'blue', 'teal', 'green', 'orange', 'red']
const cleanPrefs = (b: Record<string, unknown>): Prefs => {
  const out: Prefs = {}
  if (typeof b.status === 'string') out.status = b.status.replace(/\s+/g, ' ').trim().slice(0, 80)
  for (const k of ['sound', 'notify', 'receipts', 'typing', 'online', 'popup', 'enter'] as const) if (typeof b[k] === 'boolean') out[k] = b[k] as boolean
  if (typeof b.color === 'string' && COLORS.includes(b.color)) out.color = b.color
  if (b.font === 's' || b.font === 'm' || b.font === 'l') out.font = b.font
  if (b.side === 'left' || b.side === 'right') out.side = b.side
  return out
}
const cleanChat = (b: Record<string, unknown>): ChatPrefs => {
  const out: ChatPrefs = {}
  for (const k of ['muted', 'pinned', 'archived'] as const) if (typeof b[k] === 'boolean') out[k] = b[k] as boolean
  if (typeof b.nickname === 'string') out.nickname = b.nickname.replace(/\s+/g, ' ').trim().slice(0, 40)
  if (typeof b.color === 'string' && (b.color === '' || COLORS.includes(b.color))) out.color = b.color
  if (typeof b.emoji === 'string' && [...b.emoji].length <= 2 && b.emoji.length <= 16 && !/[A-Za-z0-9<>]/.test(b.emoji)) out.emoji = b.emoji
  return out
}
export async function prefsFor(me: number) {
  const db = sql()
  const [p, chats, files] = await Promise.all([
    db`SELECT prefs FROM msg_prefs WHERE user_id = ${me}`,
    db`SELECT conv_id, prefs FROM msg_chat_prefs WHERE user_id = ${me}`,
    db`SELECT (SELECT count(*) FROM msg_files WHERE uploader_id = ${me}) AS n, (SELECT COALESCE(sum(size), 0) FROM msg_files WHERE uploader_id = ${me}) AS bytes`,
  ])
  return {
    prefs: (p[0]?.prefs ?? {}) as Prefs,
    chats: Object.fromEntries(chats.map(c => [c.conv_id as string, c.prefs as ChatPrefs])),
    storage: { files: num(files[0].n), bytes: num(files[0].bytes) },
  }
}
export async function savePrefs(me: number, body: Record<string, unknown>) {
  const db = sql()
  if (body.convId !== undefined) {
    const convId = body.convId as string
    await membership(convId, me)
    const chat = cleanChat((body.chat ?? {}) as Record<string, unknown>)
    await db`INSERT INTO msg_chat_prefs (user_id, conv_id, prefs) VALUES (${me}, ${convId}, ${JSON.stringify(chat)}::jsonb)
      ON CONFLICT (user_id, conv_id) DO UPDATE SET prefs = msg_chat_prefs.prefs || EXCLUDED.prefs`
    return
  }
  const p = cleanPrefs((body.prefs ?? {}) as Record<string, unknown>)
  await db`INSERT INTO msg_prefs (user_id, prefs) VALUES (${me}, ${JSON.stringify(p)}::jsonb)
    ON CONFLICT (user_id) DO UPDATE SET prefs = msg_prefs.prefs || EXCLUDED.prefs, updated_at = now()`
}
export async function popupPrefs(me: number) {
  const r = await sql()`SELECT prefs FROM msg_prefs WHERE user_id = ${me}`
  const p = (r[0]?.prefs ?? {}) as Prefs
  return { popup: p.popup !== false, side: p.side === 'left' ? 'left' : 'right' }
}

// Unread messages waiting for someone who hasn't set up ALPHA 12 yet, by sender (names and counts only).
export async function waitingFor(me: number) {
  const rows = await sql()`SELECT u.name, count(*) AS n FROM msg_members m JOIN msg_messages x ON x.conv_id = m.conv_id
    JOIN app_users u ON u.id = x.sender_id
    WHERE m.user_id = ${me} AND m.left_at IS NULL AND x.kind = 'msg' AND x.ct IS NOT NULL AND x.sender_id <> ${me} AND x.id > m.last_read_id
    GROUP BY u.name ORDER BY max(x.id) DESC LIMIT 5`
  return rows.map(r => ({ name: r.name as string, count: num(r.n) }))
}

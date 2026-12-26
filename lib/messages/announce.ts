import { createHmac, timingSafeEqual } from 'node:crypto'
import { sql } from '../db'
import { mailLayout } from '../brand-mail'
import { sendMail } from '../send-mail'
import { ANNOUNCE } from './notice'

// The Messages announcement by email: the same Bangla notice as the popup on the site. The super admin starts the
// send from Admin → Messages; it goes in small batches (each run sends up to BATCH and the page asks for the next),
// remembers who already got it, and skips anyone who opted out. Every email has a one-click opt-out link.
const SITE = 'https://bappi.online'
const BATCH = 25
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

let ready: Promise<unknown> | null = null
async function ensure() {
  ready ??= (async () => {
    await sql()`CREATE TABLE IF NOT EXISTS mail_optouts (user_id int PRIMARY KEY, at timestamptz NOT NULL DEFAULT now())`
    await sql()`CREATE TABLE IF NOT EXISTS mail_announce_sent (announce_id text NOT NULL, user_id int NOT NULL, ok boolean NOT NULL, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (announce_id, user_id))`
  })().catch(e => { ready = null; throw e })
  await ready
}

const secret = () => { const s = process.env.AUTH_SECRET; if (!s) throw new Error('AUTH_SECRET is not set'); return s }
const tokenFor = (userId: number) => createHmac('sha256', secret()).update(`optout:${userId}`).digest('base64url').slice(0, 32)
export const optOutLink = (userId: number) => `${SITE}/api/messages/unsubscribe?u=${userId}&t=${tokenFor(userId)}`
export async function optOut(userId: number, token: string) {
  const want = Buffer.from(tokenFor(userId)), got = Buffer.from(token)
  if (!Number.isInteger(userId) || want.length !== got.length || !timingSafeEqual(want, got)) return false
  await ensure()
  await sql()`INSERT INTO mail_optouts (user_id) VALUES (${userId}) ON CONFLICT DO NOTHING`
  return true
}

export function announceMail(name: string, userId: number) {
  const list = `<ul style="margin:0 0 22px;padding:0;list-style:none">${ANNOUNCE.points.map((p, i) => i === ANNOUNCE.highlight
    ? `<li style="margin:0 0 12px;padding:12px 14px 12px 40px;position:relative;font-size:15px;line-height:1.65;color:#3b2a00;font-weight:700;background:#fff6d6;border:1px solid #f5d36b;border-radius:12px"><span style="position:absolute;left:14px;top:12px">⚡</span>${esc(p)}</li>`
    : `<li style="margin:0 0 10px;padding-left:26px;position:relative;font-size:15px;line-height:1.65;color:#333333"><span style="position:absolute;left:0;top:0;color:#5b4cf0;font-weight:800">✓</span>${esc(p)}</li>`).join('')}</ul>`
  const html = mailLayout({
    subject: ANNOUNCE.title, preheader: ANNOUNCE.intro, title: ANNOUNCE.title, tagline: 'BAPPI Messages', greeting: `প্রিয় ${esc(name)},`, body: esc(ANNOUNCE.intro),
    codeBlock: list, button: { text: ANNOUNCE.linkText, link: `${SITE}/messages` },
    note: `সাইটের খবর ইমেইলে আর না চাইলে <a href="${optOutLink(userId)}" style="color:#888888">এখানে ক্লিক করুন</a>।`, site: SITE,
  }).replace('<html lang="en">', '<html lang="bn">')
  const text = `প্রিয় ${name},\n\n${ANNOUNCE.title}\n\n${ANNOUNCE.intro}\n\n${ANNOUNCE.points.map(p => `• ${p}`).join('\n')}\n\n${ANNOUNCE.linkText}: ${SITE}/messages\n\nসাইটের খবর ইমেইলে আর না চাইলে: ${optOutLink(userId)}\n\n– BAPPI`
  return { subject: ANNOUNCE.title, html, text }
}

// Who would get it now: active accounts that haven't opted out and haven't been sent this announcement yet.
export async function announceStatus() {
  await ensure()
  const rows = await sql()`SELECT
      (SELECT count(*) FROM app_users u WHERE u.status = 'active' AND u.id NOT IN (SELECT user_id FROM mail_optouts) AND u.id NOT IN (SELECT user_id FROM mail_announce_sent WHERE announce_id = ${ANNOUNCE.id})) AS remaining,
      (SELECT count(*) FROM mail_announce_sent WHERE announce_id = ${ANNOUNCE.id} AND ok) AS sent,
      (SELECT count(*) FROM mail_announce_sent WHERE announce_id = ${ANNOUNCE.id} AND NOT ok) AS failed,
      (SELECT count(*) FROM mail_optouts) AS optedOut`
  const r = rows[0]
  return { id: ANNOUNCE.id, live: ANNOUNCE.live, remaining: Number(r.remaining), sent: Number(r.sent), failed: Number(r.failed), optedOut: Number(r.optedout ?? r.optedOut ?? 0) }
}

export async function announceBatch() {
  if (!ANNOUNCE.live) throw new Error('The announcement is not approved yet.')
  await ensure()
  const users = await sql()`SELECT id, name, email FROM app_users u WHERE u.status = 'active' AND u.id NOT IN (SELECT user_id FROM mail_optouts)
    AND u.id NOT IN (SELECT user_id FROM mail_announce_sent WHERE announce_id = ${ANNOUNCE.id}) ORDER BY id LIMIT ${BATCH}`
  for (const u of users) {
    const m = announceMail(u.name as string, u.id as number)
    let ok = true
    try {
      await sendMail({ fromName: 'BAPPI', to: u.email as string, subject: m.subject, text: m.text, html: m.html, headers: { 'List-Unsubscribe': `<${optOutLink(u.id as number)}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } })
    } catch { ok = false }
    await sql()`INSERT INTO mail_announce_sent (announce_id, user_id, ok) VALUES (${ANNOUNCE.id}, ${u.id as number}, ${ok}) ON CONFLICT DO NOTHING`
    await new Promise(r => setTimeout(r, 600)) // stays under the mail service's per-second limit
  }
  return announceStatus()
}

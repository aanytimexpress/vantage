import { createHmac, timingSafeEqual } from 'node:crypto'
import { sql } from '../db'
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

// Design 1 as an email: table layout with inline styles (Gmail, Outlook, phone mail apps), emoji for the icons.
const FONT = "'Hind Siliguri','Noto Sans Bengali','Nirmala UI','Segoe UI',Roboto,Arial,sans-serif"
const EMOJI: Record<string, string> = { shield: '🛡️', lock: '🔒', users: '👥', chat: '💬', smile: '😊' }
const tile = (t: typeof ANNOUNCE.tiles[number], span = false) => `<td ${span ? 'colspan="2"' : 'width="50%"'} valign="top" style="padding:6px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="background:#ffffff;border:1px solid #eee8de;border-radius:16px"><tr><td style="padding:16px;font-family:${FONT}">
    <div style="display:inline-block;width:38px;height:38px;line-height:38px;text-align:center;border-radius:11px;background:${t.color}22;font-size:20px">${EMOJI[t.icon] ?? '✓'}</div>
    <div style="margin-top:8px;font-size:15px;line-height:1.4;font-weight:700;color:#1e2030">${esc(t.title)}</div>
    <div style="font-size:13px;line-height:1.5;color:#787a8a">${esc(t.text)}</div>
  </td></tr></table></td>`

export function announceMail(name: string, userId: number) {
  const t = ANNOUNCE.tiles
  const grid = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px -6px 0"><tr>${tile(t[0])}${tile(t[1])}</tr><tr>${tile(t[2])}${tile(t[3])}</tr><tr>${tile(t[4], true)}</tr></table>`
  const year = new Date().getFullYear()
  const html = `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(ANNOUNCE.title)}</title></head>
<body style="margin:0;padding:0;background:#ece6dc" bgcolor="#ece6dc">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(ANNOUNCE.intro)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ece6dc" style="background:#ece6dc;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#fffbf4" style="max-width:560px;background:#fffbf4;background-image:radial-gradient(60% 30% at 15% 0%,#ffe2bd 0%,rgba(255,251,244,0) 70%),radial-gradient(55% 30% at 95% 0%,#cdeedd 0%,rgba(255,251,244,0) 70%);border-radius:24px;overflow:hidden">
<tr><td style="padding:32px 30px 10px;font-family:${FONT}">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td><img src="${SITE}/logo.png" width="48" height="48" alt="BAPPI" style="display:block;border-radius:14px;border:0"></td>
    <td style="padding-left:12px"><span style="display:inline-block;padding:4px 12px;border-radius:999px;background:#16a36a;color:#ffffff;font-size:13px;font-weight:700">${esc(ANNOUNCE.badge)}</span></td>
  </tr></table>
  <p style="margin:18px 0 0;font-size:15px;color:#5a5c6e">প্রিয় ${esc(name)},</p>
  <h1 style="margin:6px 0 4px;font-size:28px;line-height:1.3;font-weight:800;color:#181a28">${esc(ANNOUNCE.title)}</h1>
  <p style="margin:0 0 18px;font-size:16px;line-height:1.6;color:#5a5c6e">${esc(ANNOUNCE.intro)}</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ff8a4c" style="background:#ff8a4c;background-image:linear-gradient(135deg,#ffaa3c,#ff7043);border-radius:20px"><tr>
    <td width="76" style="padding:18px 0 18px 20px"><div style="width:56px;height:56px;line-height:56px;text-align:center;border-radius:50%;background:#ffffff;font-size:28px">⚡</div></td>
    <td style="padding:18px 20px 18px 14px;font-family:${FONT}"><div style="font-size:22px;line-height:1.3;font-weight:800;color:#ffffff">${esc(ANNOUNCE.hero.title)}</div><div style="font-size:14px;color:#fff0e1">${esc(ANNOUNCE.hero.text)}</div></td>
  </tr></table>
  ${grid}
  <p style="margin:14px 0;font-size:13px;line-height:1.6;color:#8c785a">${esc(ANNOUNCE.pin)}</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td bgcolor="#181a28" align="center" style="background:#181a28;border-radius:14px">
    <a href="${SITE}/messages" target="_blank" style="display:block;padding:14px 16px;font-family:${FONT};font-size:17px;font-weight:700;color:#ffffff;text-decoration:none">${esc(ANNOUNCE.linkText)}</a>
  </td></tr></table>
  <p style="margin:18px 0 8px;font-size:12px;line-height:1.6;color:#9a9cab;text-align:center">সাইটের খবর ইমেইলে আর না চাইলে <a href="${optOutLink(userId)}" style="color:#9a9cab">এখানে ক্লিক করুন</a>।</p>
</td></tr>
<tr><td align="center" bgcolor="#f6f0e6" style="background:#f6f0e6;padding:14px;font:12px/1.7 ${FONT};color:#9a9cab">&copy; ${year} BAPPI &middot; <a href="${SITE}" style="color:#5a5c6e;text-decoration:none">bappi.online</a></td></tr>
</table></td></tr></table></body></html>`
  const text = `প্রিয় ${name},\n\n${ANNOUNCE.title}\n${ANNOUNCE.intro}\n\n⚡ ${ANNOUNCE.hero.title}: ${ANNOUNCE.hero.text}\n${t.map(x => `• ${x.title}: ${x.text}`).join('\n')}\n\n${ANNOUNCE.pin}\n\n${ANNOUNCE.linkText}: ${SITE}/messages\n\nসাইটের খবর ইমেইলে আর না চাইলে: ${optOutLink(userId)}\n\n– BAPPI`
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
  return { id: ANNOUNCE.id, live: ANNOUNCE.mail, remaining: Number(r.remaining), sent: Number(r.sent), failed: Number(r.failed), optedOut: Number(r.optedout ?? r.optedOut ?? 0) }
}

export async function announceBatch() {
  if (!ANNOUNCE.mail) throw new Error('The announcement email is not turned on yet.')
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

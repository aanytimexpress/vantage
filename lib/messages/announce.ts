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

// Card C as an email: table layout with inline styles (Gmail, Outlook, phone mail apps). Orange "2 GB" strip on the
// left (solid colour where a mail app drops gradients), three ticked lines and a dark button on the right.
const FONT = "'Hind Siliguri','Noto Sans Bengali','Nirmala UI','Segoe UI',Roboto,Arial,sans-serif"

export function announceMail(name: string, userId: number) {
  const a = ANNOUNCE
  const year = new Date().getFullYear()
  const points = a.points.map(p => `<tr><td width="24" valign="top" style="padding:3px 0;font-family:${FONT};font-size:15px;line-height:1.5;color:#16a36a;font-weight:700">&#10003;</td><td style="padding:3px 0;font-family:${FONT};font-size:15px;line-height:1.5;color:#282a3a">${esc(p)}</td></tr>`).join('')
  const html = `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(a.title)}</title></head>
<body style="margin:0;padding:0;background:#ece6dc" bgcolor="#ece6dc">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(a.sub)}: ${esc(a.gb)} ${esc(a.gbUnit)} ${esc(a.gbText)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ece6dc" style="background:#ece6dc;padding:28px 12px"><tr><td align="center">
<p style="max-width:520px;margin:0 0 10px;font-family:${FONT};font-size:14px;color:#5a5c6e;text-align:left">প্রিয় ${esc(name)},</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#fffbf4" style="max-width:520px;background:#fffbf4;border-radius:24px;overflow:hidden">
<tr>
  <td width="130" valign="middle" align="center" bgcolor="#ff7a45" style="width:130px;background:#ff7a45;background-image:linear-gradient(180deg,#ffaa3c 0%,#ff7043 60%,#ec4899 100%);padding:28px 8px;font-family:${FONT};color:#ffffff">
    <img src="${SITE}/logo.png" width="56" height="56" alt="BAPPI" style="display:block;margin:0 auto 22px;border-radius:16px;border:0">
    <div style="font-size:52px;line-height:1;font-weight:700;color:#ffffff">${esc(a.gb)}</div>
    <div style="margin-top:6px;font-size:26px;line-height:1.1;font-weight:800;color:#ffffff">${esc(a.gbUnit)}</div>
    <div style="margin-top:6px;font-size:13px;font-weight:600;color:#fff0e1">${esc(a.gbText)}</div>
  </td>
  <td valign="top" style="padding:26px 22px 18px;font-family:${FONT}">
    <h1 style="margin:0 0 2px;font-size:22px;line-height:1.3;font-weight:800;color:#181a28">${esc(a.title)}</h1>
    <p style="margin:0 0 12px;font-size:13px;color:#646676">${esc(a.sub)}</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px">${points}</table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td bgcolor="#181a28" align="center" style="background:#181a28;border-radius:12px">
      <a href="${SITE}/messages" target="_blank" style="display:block;padding:12px 14px;font-family:${FONT};font-size:15px;font-weight:700;color:#ffffff;text-decoration:none">${esc(a.linkText)}</a>
    </td></tr></table>
  </td>
</tr></table>
<p style="max-width:520px;margin:16px 0 0;font-family:${FONT};font-size:12px;line-height:1.7;color:#9a9cab;text-align:center">সাইটের খবর ইমেইলে আর না চাইলে <a href="${optOutLink(userId)}" style="color:#9a9cab">এখানে ক্লিক করুন</a>।<br>&copy; ${year} BAPPI &middot; <a href="${SITE}" style="color:#5a5c6e;text-decoration:none">bappi.online</a></p>
</td></tr></table></body></html>`
  const text = `প্রিয় ${name},\n\n${a.title}\n${a.sub}\n\n${a.gb} ${a.gbUnit} ${a.gbText}\n${a.points.map(p => `✓ ${p}`).join('\n')}\n\n${a.linkText}: ${SITE}/messages\n\nসাইটের খবর ইমেইলে আর না চাইলে: ${optOutLink(userId)}\n\n– BAPPI`
  return { subject: a.title, html, text }
}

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

// One copy to the admin who asks (their own account address only), to see it in a real inbox. Not counted as sent.
export async function announceTest(admin: { id: number; name: string; email: string }) {
  const m = announceMail(admin.name, admin.id)
  await sendMail({ fromName: 'BAPPI', to: admin.email, subject: `[Test] ${m.subject}`, text: m.text, html: m.html })
  return { to: admin.email }
}

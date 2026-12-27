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

// The email (design C, picked by the owner on Dec 26): white and purple, a small sample chat window at the top, all
// nine features with purple ticks, three steps and a purple button. Table layout with inline styles so it holds in
// Gmail, Outlook and phone mail apps; gradients fall back to a solid colour where a mail app drops them.
const FONT = "'Hind Siliguri','Noto Sans Bengali','Nirmala UI','Segoe UI',Roboto,Arial,sans-serif"
const PURPLE = '#6d28d9'
const MAIL = {
  subject: 'ALPHA 12 এসে গেছে: bappi.online-এর নিজের এনক্রিপ্টেড মেসেঞ্জার',
  title: 'ALPHA 12 এসে গেছে',
  tag: 'bappi.online-এর নিজের এনক্রিপ্টেড মেসেঞ্জার',
  chat: [['হাই! ALPHA 12 দেখেছেন?', false], ['হ্যাঁ! এখানে ২ GB ফাইলও যায়', true], ['আর অ্যাডমিনও পড়তে পারে না', false]] as [string, boolean][],
  intro: 'এখন থেকে সাইটের যেকোনো ইউজারের সাথে সরাসরি চ্যাট করতে পারবেন, অন্য মেসেঞ্জার অ্যাপের মতোই। মেসেজ, ছবি, ফাইল সব থাকবে শুধু আপনার আর যার সাথে কথা বলছেন তার মধ্যে।',
  featHead: 'ALPHA 12-এ যা যা পাবেন',
  feats: [
    ['এন্ড-টু-এন্ড এনক্রিপ্টেড', 'মেসেজ আর ফাইল আপনার ডিভাইসেই লক হয়। শুধু আপনি আর প্রাপক পড়তে পারবেন।'],
    ['অ্যাডমিনও পড়তে পারবেন না', 'সাইটের অ্যাডমিনও কারো চ্যাট দেখতে পারেন না, এভাবেই বানানো হয়েছে।'],
    ['২ GB পর্যন্ত ফাইল', 'ছবি, ভিডিও, ডিজাইন ফাইল পাঠান, দ্রুত আপলোড আর ডাউনলোড।'],
    ['সবাই আগে থেকেই ফ্রেন্ড', 'কাউকে খুঁজে অ্যাড করতে হবে না। চাইলে আনফ্রেন্ড বা ব্লক করতে পারবেন।'],
    ['এক-এক আর গ্রুপ চ্যাট', 'যত খুশি গ্রুপ খুলুন, টিম বা বন্ধুদের নিয়ে।'],
    ['ইমোজি আর রিঅ্যাকশন', 'মেসেজে ইমোজি দিন, রিপ্লাই করুন, রিঅ্যাকশন দিন।'],
    ['মেসেজ কখনো মুছে যায় না', 'লগআউট করলে বা পিসি বন্ধ করলেও সব মেসেজ থেকে যায়।'],
    ['সব পেজে চ্যাট পপআপ', 'সাইটের যেকোনো পেজ থেকে চ্যাট করুন, ফুল স্ক্রিন বা ছোট করে রাখুন।'],
    ['৪ ডিজিটের PIN বা ফিঙ্গারপ্রিন্ট', 'একটা PIN সেট করলেই হয়ে গেল, পরে ফিঙ্গারপ্রিন্ট দিয়েও খুলতে পারবেন।'],
  ],
  stepsHead: 'তিন ধাপে শুরু',
  steps: ['bappi.online-এ লগইন করুন', 'উপরের ALPHA 12 লিঙ্কে বা নিচের চ্যাট বাবলে চাপুন', '৪ ডিজিটের PIN সেট করুন, তারপর যেকোনো নামে চাপ দিয়ে চ্যাট শুরু করুন'],
  note: 'কেউ আপনাকে আগেই মেসেজ পাঠিয়ে থাকলে PIN সেট করলেই সেগুলো দেখতে পাবেন।',
  cta: 'ALPHA 12 খুলুন',
}

export function announceMail(name: string, userId: number) {
  const m = MAIL, year = new Date().getFullYear(), f = `font-family:${FONT}`
  const bubble = ([t, me]: [string, boolean]) => `<tr><td align="${me ? 'right' : 'left'}" style="padding:5px 16px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="${me ? PURPLE : '#f1f0f7'}" style="background:${me ? PURPLE : '#f1f0f7'};border-radius:16px;padding:8px 14px;${f};font-size:14px;line-height:1.4;color:${me ? '#ffffff' : '#181826'}">${esc(t)}</td></tr></table></td></tr>`
  const feats = m.feats.map(([t, d]) => `<tr><td width="42" valign="top" style="padding:0 0 18px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="28" height="28" align="center" valign="middle" bgcolor="${PURPLE}" style="width:28px;height:28px;background:${PURPLE};border-radius:8px;font-family:Arial,sans-serif;font-size:15px;font-weight:700;line-height:28px;color:#ffffff">&#10003;</td></tr></table></td><td valign="top" style="padding:0 0 18px;${f}"><div style="font-size:16px;line-height:1.35;font-weight:700;color:#181826">${esc(t)}</div><div style="margin-top:3px;font-size:14px;line-height:1.55;color:#64667a">${esc(d)}</div></td></tr>`).join('')
  const steps = m.steps.map((t, i) => `<td class="st" width="33%" valign="top" style="padding:0 ${i < 2 ? '6px' : '0'} 0 ${i > 0 ? '6px' : '0'}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td bgcolor="#f5f1ff" style="background:#f5f1ff;border-radius:16px;padding:14px 14px 16px;${f}"><div style="font-size:28px;line-height:1.1;font-weight:700;color:${PURPLE}">${'১২৩'[i]}</div><div style="margin-top:8px;font-size:14px;line-height:1.5;font-weight:500;color:#181826">${esc(t)}</div></td></tr></table></td>`).join('')
  const html = `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(m.title)}</title>
<style>@media (max-width:520px){.st{display:block!important;width:100%!important;padding:0 0 10px!important}.px{padding-left:22px!important;padding-right:22px!important}.h1{font-size:28px!important}}</style></head>
<body style="margin:0;padding:0;background:#f0eef6" bgcolor="#f0eef6">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(m.tag)}। অ্যাডমিনও চ্যাট দেখতে পারেন না, ২ GB পর্যন্ত ফাইল, সবাই আগে থেকেই ফ্রেন্ড।</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f0eef6" style="background:#f0eef6;padding:24px 10px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:600px;background:#ffffff">
<tr><td bgcolor="#f5f1ff" class="px" style="background:#f5f1ff;padding:28px 40px 30px">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr><td><img src="${SITE}/logo.png" width="40" height="40" alt="" style="display:block;border-radius:11px;border:0"></td><td style="padding-left:12px;font-family:Arial,sans-serif;font-size:18px;font-weight:700;color:#181826">BAPPI</td></tr></table>
  <h1 class="h1" style="margin:26px 0 6px;${f};font-size:34px;line-height:1.25;font-weight:700;color:#181826;text-align:center">${esc(m.title)}</h1>
  <p style="margin:0 0 22px;${f};font-size:16px;line-height:1.5;font-weight:500;color:${PURPLE};text-align:center">${esc(m.tag)}</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:440px;margin:0 auto;background:#ffffff;border-radius:20px;box-shadow:0 10px 30px rgba(80,40,160,.18)">
    <tr><td bgcolor="#f45e8c" style="background:#f45e8c;background-image:linear-gradient(90deg,#ff9f43,#f45e8c 55%,#8b5cf6);border-radius:20px 20px 0 0;padding:11px 18px;font-family:Arial,sans-serif;font-size:15px;font-weight:700;color:#ffffff">&#128274; ALPHA 12</td></tr>
    <tr><td style="padding:10px 0 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${m.chat.map(bubble).join('')}</table></td></tr>
  </table>
</td></tr>
<tr><td class="px" style="padding:30px 40px 10px;${f}">
  <p style="margin:0 0 12px;font-size:15px;color:#64667a">প্রিয় ${esc(name)},</p>
  <p style="margin:0 0 28px;font-size:15px;line-height:1.7;color:#64667a">${esc(m.intro)}</p>
  <h2 style="margin:0 0 20px;font-size:21px;line-height:1.3;font-weight:700;color:#181826">${esc(m.featHead)}</h2>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${feats}</table>
  <h2 style="margin:12px 0 18px;font-size:21px;line-height:1.3;font-weight:700;color:#181826">${esc(m.stepsHead)}</h2>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${steps}</tr></table>
  <p style="margin:18px 0 24px;font-size:14px;line-height:1.6;color:${PURPLE}">${esc(m.note)}</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td bgcolor="${PURPLE}" align="center" style="background:${PURPLE};border-radius:30px">
    <a href="${SITE}/messages" target="_blank" style="display:block;padding:16px 18px;${f};font-size:18px;font-weight:700;color:#ffffff;text-decoration:none">${esc(m.cta)}</a>
  </td></tr></table>
</td></tr>
<tr><td class="px" style="padding:22px 40px 30px">
  <p style="margin:0;border-top:1px solid #ecebf4;padding-top:18px;${f};font-size:12px;line-height:1.8;color:#9696a8;text-align:center">সাইটের খবর ইমেইলে আর না চাইলে <a href="${optOutLink(userId)}" style="color:#9696a8">এখানে ক্লিক করুন</a>।<br>&copy; ${year} BAPPI &middot; <a href="${SITE}" style="color:#64667a;text-decoration:none">bappi.online</a></p>
</td></tr>
</table></td></tr></table></body></html>`
  const text = `প্রিয় ${name},\n\n${m.title}\n${m.tag}\n\n${m.intro}\n\n${m.featHead}:\n${m.feats.map(([t, d]) => `✓ ${t}: ${d}`).join('\n')}\n\n${m.stepsHead}:\n${m.steps.map((t, i) => `${'১২৩'[i]}. ${t}`).join('\n')}\n\n${m.note}\n\n${m.cta}: ${SITE}/messages\n\nসাইটের খবর ইমেইলে আর না চাইলে: ${optOutLink(userId)}\n\n– BAPPI`
  return { subject: m.subject, html, text }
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

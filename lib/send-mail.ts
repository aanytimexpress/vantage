import nodemailer from 'nodemailer'
import { SUPER_ADMIN_EMAIL } from './users'

// One way out for every email the site sends.
// - With RESEND_API_KEY: through Resend, from the site's own domain (no-reply@bappi.online, or RESEND_FROM),
//   signed for bappi.online (DKIM, SPF on send.bappi.online, DMARC), so it reaches the inbox, not spam.
// - Without it: the team Gmail with an App Password, as before.
// Replies go to the team Gmail either way, unless the caller sets its own Reply-To.
export type Mail = { fromName: string; to: string; subject: string; text: string; html: string; replyTo?: string; headers?: Record<string, string> }

export const mailReady = () => Boolean(process.env.RESEND_API_KEY || process.env.GMAIL_APP_PASSWORD)
const teamAddress = () => process.env.GMAIL_USER || SUPER_ADMIN_EMAIL
const clean = (s: string) => s.replace(/[<>"\r\n]/g, '').trim()

export async function sendMail(m: Mail) {
  const replyTo = m.replyTo ?? teamAddress()
  const key = process.env.RESEND_API_KEY
  if (key) {
    const from = `${clean(m.fromName)} <${process.env.RESEND_FROM || 'no-reply@bappi.online'}>`
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [m.to], subject: m.subject, text: m.text, html: m.html, reply_to: replyTo, headers: m.headers }),
    })
    if (res.ok) return
    const body = await res.text().catch(() => '')
    console.error('Resend refused the email', res.status, body.slice(0, 300))
    // If Resend can't send (domain not verified yet, key revoked), fall back to Gmail so nobody is left without the email.
    if (!process.env.GMAIL_APP_PASSWORD) throw new Error(`The email could not be sent (Resend ${res.status}).`)
  }
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '')
  if (!pass) throw new Error('No email sender is set up (RESEND_API_KEY or GMAIL_APP_PASSWORD).')
  const user = teamAddress()
  const transport = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } })
  await transport.sendMail({ from: { name: clean(m.fromName), address: user }, replyTo, to: m.to, subject: m.subject, text: m.text, html: m.html, headers: m.headers })
}

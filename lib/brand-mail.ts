import nodemailer from 'nodemailer'
import { SUPER_ADMIN_EMAIL } from './users'

// Branded account emails (verify email, reset password), sent from the site's Gmail with an App Password.
// Gmail signs every message (DKIM/SPF), so these land in the inbox far more often than Firebase's default sender.
export const brandMailReady = () => Boolean(process.env.GMAIL_APP_PASSWORD)

type Kind = 'verify' | 'reset'
const COPY: Record<Kind, { subject: string; preheader: string; title: string; body: string; button: string; note: string }> = {
  verify: {
    subject: 'Confirm your email to start using BAPPI',
    preheader: 'One click and your account is ready.',
    title: 'Confirm your email',
    body: 'Thanks for joining BAPPI, your all-in-one digital workspace. Confirm this email address to finish creating your account.',
    button: 'Confirm email address',
    note: 'This link works for 3 days. If you didn’t create an account, you can safely ignore this email.',
  },
  reset: {
    subject: 'Reset your BAPPI password',
    preheader: 'Choose a new password in under a minute.',
    title: 'Reset your password',
    body: 'We got a request to reset the password for your BAPPI account. Choose a new password with the button below.',
    button: 'Choose a new password',
    note: 'This link works for 1 hour. If you didn’t ask for this, ignore this email; your password stays the same.',
  },
}
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

// Table-based layout with inline styles so it looks the same in Gmail, Outlook and phone mail apps.
// Deliberately plain: logo, title, one line of text, one button, the fallback link and a short footer.
const FONT = "'Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,Helvetica,Arial,sans-serif"
function html(kind: Kind, name: string, link: string, site: string) {
  const c = COPY[kind]
  const year = new Date().getFullYear()
  const host = site.replace(/^https?:\/\//, '')
  const expiry = kind === 'verify' ? 'This link expires in 3 days.' : 'This link expires in 1 hour.'
  const ignore = kind === 'verify' ? 'If you didn’t create an account, you can ignore this email.' : 'If you didn’t ask for this, you can ignore this email. Your password stays the same.'
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${c.subject}</title></head>
<body style="margin:0;padding:0;background:#f5f6f8;-webkit-font-smoothing:antialiased">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${c.preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f6f8;padding:40px 16px">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">
    <tr><td style="padding:0 4px 20px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="width:32px;height:32px"><img src="https://bappi.online/logo.png" width="32" height="32" alt="BAPPI" style="display:block;border-radius:9px"></td>
        <td style="padding-left:10px;font:700 16px ${FONT};color:#111827">BAPPI</td>
      </tr></table>
    </td></tr>
    <tr><td style="background:#ffffff;border:1px solid #e5e7eb;border-radius:14px;padding:36px 36px 32px;font-family:${FONT}">
      <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:700;color:#111827">${c.title}</h1>
      <p style="margin:0 0 8px;font-size:15px;line-height:1.6;color:#374151">Hi ${esc(name)},</p>
      <p style="margin:0 0 28px;font-size:15px;line-height:1.6;color:#374151">${c.body}</p>
      <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:10px;background:#5b4cf0">
        <a href="${link}" target="_blank" style="display:inline-block;padding:13px 26px;font:600 15px ${FONT};color:#ffffff;text-decoration:none;border-radius:10px">${c.button}</a>
      </td></tr></table>
      <p style="margin:28px 0 0;font-size:13px;line-height:1.6;color:#6b7280">${expiry} ${ignore}</p>
      <div style="height:1px;background:#f0f1f3;margin:24px 0 18px"></div>
      <p style="margin:0 0 4px;font-size:12px;line-height:1.6;color:#9ca3af">Button not working? Paste this link into your browser:</p>
      <p style="margin:0;font-size:12px;line-height:1.6;word-break:break-all"><a href="${link}" style="color:#5b4cf0;text-decoration:none">${link}</a></p>
    </td></tr>
    <tr><td align="center" style="padding:20px 12px 0;font:12px/1.7 ${FONT};color:#9ca3af">
      &copy; ${year} BAPPI &middot; <a href="${site}" style="color:#9ca3af;text-decoration:none">${host}</a>
    </td></tr>
  </table>
</td></tr></table></body></html>`
}
const text = (kind: Kind, name: string, link: string) => `Hi ${name},\n\n${COPY[kind].body}\n\n${COPY[kind].button}: ${link}\n\n${COPY[kind].note}\n\n– BAPPI`

export const previewHtml = (kind: Kind, name: string, link: string, site: string) => html(kind, name, link, site)
export async function sendBrandMail(kind: Kind, to: string, name: string, link: string, site: string) {
  const user = process.env.GMAIL_USER || SUPER_ADMIN_EMAIL
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '')
  if (!pass) throw new Error('GMAIL_APP_PASSWORD is not set')
  const transport = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } })
  await transport.sendMail({
    from: { name: 'BAPPI Team', address: user }, replyTo: user, to,
    subject: COPY[kind].subject, text: text(kind, name, link), html: html(kind, name, link, site),
    headers: { 'X-Entity-Ref-ID': `${kind}-${Date.now()}` },
  })
}

import { mailReady, sendMail } from './send-mail'

// Branded account emails (verify email, reset password), sent from bappi.online through Resend (or the team Gmail
// as a fallback). Both are signed (DKIM/SPF), so these land in the inbox far more often than Firebase's default sender.
export const brandMailReady = mailReady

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
// Design B: a purple-to-blue gradient banner with the logo and title, a white body, one round button.
// Solid bgcolor fallbacks sit under every gradient for mail apps that don't draw gradients (Outlook).
const FONT = "'Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,Helvetica,Arial,sans-serif"
export function mailLayout(o: { subject: string; preheader: string; title: string; tagline: string; greeting: string; body: string; button?: { text: string; link: string }; note: string; site: string; codeBlock?: string }) {
  const year = new Date().getFullYear()
  const host = o.site.replace(/^https?:\/\//, '')
  const button = o.button ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#5b4cf0" style="border-radius:999px;background:#5b4cf0">
            <a href="${o.button.link}" target="_blank" style="display:inline-block;padding:15px 34px;font:700 16px ${FONT};color:#ffffff;text-decoration:none;border-radius:999px">${o.button.text}</a>
          </td></tr></table>
        </td></tr></table>` : ''
  const fallback = o.button ? `<div style="height:1px;background:#eeeef5;margin:26px 0 16px;line-height:1px;font-size:0">&nbsp;</div>
        <p style="margin:0 0 4px;font-size:12px;line-height:1.6;color:#999999;text-align:center">Button not working? Paste this link into your browser:</p>
        <p style="margin:0;font-size:12px;line-height:1.6;word-break:break-all;text-align:center"><a href="${o.button.link}" style="color:#5b4cf0;text-decoration:none">${o.button.link}</a></p>` : ''
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${o.subject}</title></head>
<body style="margin:0;padding:0;background:#eef0f7;-webkit-font-smoothing:antialiased" bgcolor="#eef0f7">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${o.preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#eef0f7" style="background:#eef0f7;padding:32px 16px">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:520px;background:#ffffff;border-radius:20px;overflow:hidden">
    <tr><td align="center" bgcolor="#6a45f5" style="background:#6a45f5;background-image:linear-gradient(135deg,#5b4cf0 0%,#8a3ffc 55%,#22d3ee 130%);padding:40px 24px 34px;font-family:${FONT}">
      <img src="https://bappi.online/logo.png" width="64" height="64" alt="BAPPI" style="display:block;margin:0 auto;border-radius:18px;border:0">
      <h1 style="margin:18px 0 6px;font-size:26px;line-height:1.25;font-weight:800;color:#ffffff">${o.title}</h1>
      <p style="margin:0;font-size:14px;line-height:1.5;color:#e9e5ff">${o.tagline}</p>
    </td></tr>
    <tr><td style="padding:34px 34px 30px;font-family:${FONT}">
      <p style="margin:0 0 6px;font-size:15px;line-height:1.65;color:#333333">${o.greeting}</p>
      <p style="margin:0 0 26px;font-size:15px;line-height:1.65;color:#333333">${o.body}</p>
      ${o.codeBlock ?? ''}${button}
      <p style="margin:26px 0 0;font-size:13px;line-height:1.65;color:#888888;text-align:center">${o.note}</p>
      ${fallback}
    </td></tr>
    <tr><td align="center" bgcolor="#f7f7fb" style="background:#f7f7fb;padding:16px 12px;font:12px/1.7 ${FONT};color:#999999">
      &copy; ${year} BAPPI &middot; <a href="${o.site}" style="color:#5b4cf0;text-decoration:none">${host}</a>
    </td></tr>
  </table>
</td></tr></table></body></html>`
}
function html(kind: Kind, name: string, link: string, site: string) {
  const c = COPY[kind]
  const expiry = kind === 'verify' ? 'This link expires in 3 days.' : 'This link expires in 1 hour.'
  const ignore = kind === 'verify' ? 'If you didn’t create an account, you can ignore this email.' : 'If you didn’t ask for this, you can ignore this email. Your password stays the same.'
  return mailLayout({ subject: c.subject, preheader: c.preheader, title: c.title, tagline: c.preheader, greeting: `Hi ${esc(name)},`, body: c.body, button: { text: c.button, link }, note: `${expiry} ${ignore}`, site })
}
const text = (kind: Kind, name: string, link: string) => `Hi ${name},\n\n${COPY[kind].body}\n\n${COPY[kind].button}: ${link}\n\n${COPY[kind].note}\n\n– BAPPI`

export const previewHtml = (kind: Kind, name: string, link: string, site: string) => html(kind, name, link, site)
export async function sendBrandMail(kind: Kind, to: string, name: string, link: string, site: string) {
  await sendMail({ fromName: 'BAPPI', to, subject: COPY[kind].subject, text: text(kind, name, link), html: html(kind, name, link, site), headers: { 'X-Entity-Ref-ID': `${kind}-${Date.now()}` } })
}

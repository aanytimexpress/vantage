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
// Matches the site: dark navy page, a purple-to-blue glow line, the BAPPI logo, one gradient button.
// Solid bgcolor fallbacks sit under every gradient for mail apps that don't draw gradients (Outlook).
const FONT = "'Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,Helvetica,Arial,sans-serif"
function html(kind: Kind, name: string, link: string, site: string) {
  const c = COPY[kind]
  const year = new Date().getFullYear()
  const host = site.replace(/^https?:\/\//, '')
  const expiry = kind === 'verify' ? 'This link expires in 3 days.' : 'This link expires in 1 hour.'
  const ignore = kind === 'verify' ? 'If you didn’t create an account, you can ignore this email.' : 'If you didn’t ask for this, you can ignore this email. Your password stays the same.'
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light"><title>${c.subject}</title></head>
<body style="margin:0;padding:0;background:#0b0b1f;-webkit-font-smoothing:antialiased" bgcolor="#0b0b1f">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${c.preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#0b0b1f" style="background:#0b0b1f;background-image:radial-gradient(120% 60% at 50% 0%,#2a1f6e 0%,#0b0b1f 60%);padding:40px 16px">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
    <tr><td align="center" style="padding:0 0 24px">
      <img src="https://bappi.online/logo.png" width="56" height="56" alt="BAPPI" style="display:block;border-radius:16px;border:0">
      <div style="margin-top:10px;font:800 18px ${FONT};letter-spacing:2px;color:#ffffff">BAPPI</div>
    </td></tr>
    <tr><td bgcolor="#14142e" style="background:#14142e;border:1px solid #2c2a5c;border-radius:18px;overflow:hidden">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td height="4" bgcolor="#7c5cff" style="height:4px;line-height:4px;font-size:0;background:#7c5cff;background-image:linear-gradient(90deg,#a855f7,#6d78ff,#22d3ee)">&nbsp;</td></tr></table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:34px 34px 30px;font-family:${FONT}">
        <h1 style="margin:0 0 14px;font-size:24px;line-height:1.3;font-weight:800;color:#ffffff">${c.title}</h1>
        <p style="margin:0 0 8px;font-size:15px;line-height:1.65;color:#c9cbe8">Hi ${esc(name)},</p>
        <p style="margin:0 0 28px;font-size:15px;line-height:1.65;color:#c9cbe8">${c.body}</p>
        <table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#7c5cff" style="border-radius:12px;background:#7c5cff;background-image:linear-gradient(135deg,#6d78ff,#a855f7)">
          <a href="${link}" target="_blank" style="display:inline-block;padding:14px 28px;font:700 15px ${FONT};color:#ffffff;text-decoration:none;border-radius:12px">${c.button} &rarr;</a>
        </td></tr></table>
        <p style="margin:26px 0 0;font-size:13px;line-height:1.65;color:#8e90b8">${expiry} ${ignore}</p>
        <div style="height:1px;background:#2c2a5c;margin:24px 0 16px;line-height:1px;font-size:0">&nbsp;</div>
        <p style="margin:0 0 4px;font-size:12px;line-height:1.6;color:#8e90b8">Button not working? Paste this link into your browser:</p>
        <p style="margin:0;font-size:12px;line-height:1.6;word-break:break-all"><a href="${link}" style="color:#a99bff;text-decoration:none">${link}</a></p>
      </td></tr></table>
    </td></tr>
    <tr><td align="center" style="padding:22px 12px 0;font:12px/1.7 ${FONT};color:#6f7199">
      Free design tools, team hours and file review for designers.<br>
      &copy; ${year} BAPPI &middot; <a href="${site}" style="color:#a99bff;text-decoration:none">${host}</a>
    </td></tr>
  </table>
</td></tr></table></body></html>`
}
const text = (kind: Kind, name: string, link: string) => `Hi ${name},\n\n${COPY[kind].body}\n\n${COPY[kind].button}: ${link}\n\n${COPY[kind].note}\n\n– BAPPI`

export const previewHtml = (kind: Kind, name: string, link: string, site: string) => html(kind, name, link, site)
export async function sendBrandMail(kind: Kind, to: string, name: string, link: string, site: string) {
  await sendMail({ fromName: 'BAPPI', to, subject: COPY[kind].subject, text: text(kind, name, link), html: html(kind, name, link, site), headers: { 'X-Entity-Ref-ID': `${kind}-${Date.now()}` } })
}

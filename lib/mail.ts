import { SUPER_ADMIN_EMAIL } from './users'
import { mailReady, sendMail } from './send-mail'

export class MailNotConfigured extends Error {}

const subjects = { signup: 'Confirm your email', reset: 'Reset your password' } as const
const intros = { signup: 'Use this code to finish creating your BAPPI account:', reset: 'Use this code to set a new password for your BAPPI account:' } as const

// Sends from bappi.online through Resend, or the team Gmail as a fallback (see send-mail.ts).
export async function sendCodeEmail(to: string, code: string, minutes: number, purpose: 'signup' | 'reset') {
  if (!mailReady()) throw new MailNotConfigured('No email sender is set up')
  await sendMail({
    fromName: 'BAPPI',
    to,
    subject: `${code} is your code to ${purpose === 'signup' ? 'confirm your email' : 'reset your password'}`,
    text: `${intros[purpose]} ${code}\n\nIt works for ${minutes} minutes. If you didn't ask for it, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;color:#1e1f22">
      <p style="margin:0 0 4px;font-size:18px;font-weight:700">${subjects[purpose]}</p>
      <p style="margin:0 0 10px;font-size:15px">${intros[purpose]}</p>
      <p style="margin:0 0 16px;font-size:34px;font-weight:700;letter-spacing:6px;color:#5865f2">${code}</p>
      <p style="margin:0;font-size:13px;color:#5c5e66">It works for ${minutes} minutes. If you didn't ask for it, you can ignore this email.</p>
    </div>`,
  })
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

// A message from the public contact form, sent to the site owner with the visitor's address as Reply-To.
export async function sendContactEmail(name: string, email: string, subject: string, message: string) {
  if (!mailReady()) throw new MailNotConfigured('No email sender is set up')
  await sendMail({
    fromName: 'BAPPI contact form',
    to: SUPER_ADMIN_EMAIL,
    replyTo: `${name.replace(/[<>"\r\n]/g, '')} <${email}>`,
    subject: `Contact form: ${subject || 'New message'}`.replace(/[\r\n]+/g, ' ').slice(0, 160),
    text: `From: ${name} <${email}>\n\n${message}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;color:#1e1f22"><p><strong>${escapeHtml(name)}</strong> &lt;${escapeHtml(email)}&gt;</p><p style="white-space:pre-wrap">${escapeHtml(message)}</p></div>`,
  })
}

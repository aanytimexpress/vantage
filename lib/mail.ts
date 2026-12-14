import nodemailer from 'nodemailer'
import { SUPER_ADMIN_EMAIL } from './users'

export class MailNotConfigured extends Error {}

const subjects = { signup: 'Confirm your email', reset: 'Reset your password' } as const
const intros = { signup: 'Use this code to finish creating your JUST BAPPI account:', reset: 'Use this code to set a new password for your JUST BAPPI account:' } as const

// Sends from the team Gmail with an App Password (free, about 500 emails a day).
export async function sendCodeEmail(to: string, code: string, minutes: number, purpose: 'signup' | 'reset') {
  const user = process.env.GMAIL_USER || SUPER_ADMIN_EMAIL
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '')
  if (!pass) throw new MailNotConfigured('GMAIL_APP_PASSWORD is not set')
  const transport = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } })
  await transport.sendMail({
    from: `JUST BAPPI <${user}>`,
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
  const user = process.env.GMAIL_USER || SUPER_ADMIN_EMAIL
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '')
  if (!pass) throw new MailNotConfigured('GMAIL_APP_PASSWORD is not set')
  const transport = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } })
  await transport.sendMail({
    from: `BAPPI contact form <${user}>`,
    to: SUPER_ADMIN_EMAIL,
    replyTo: `${name.replace(/[<>"\r\n]/g, '')} <${email}>`,
    subject: `Contact form: ${subject || 'New message'}`.replace(/[\r\n]+/g, ' ').slice(0, 160),
    text: `From: ${name} <${email}>\n\n${message}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;color:#1e1f22"><p><strong>${escapeHtml(name)}</strong> &lt;${escapeHtml(email)}&gt;</p><p style="white-space:pre-wrap">${escapeHtml(message)}</p></div>`,
  })
}

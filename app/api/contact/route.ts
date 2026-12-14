import { NextResponse } from 'next/server'
import { MailNotConfigured, sendContactEmail } from '@/lib/mail'

// Public contact form. A hidden field catches simple bots, and each address may send a few messages an hour.
const recent = new Map<string, number[]>()
const LIMIT = 5, WINDOW = 60 * 60 * 1000

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const str = (k: string, max: number) => typeof body[k] === 'string' ? (body[k] as string).trim().slice(0, max) : ''
  if (str('website', 200)) return NextResponse.json({ ok: true })
  const name = str('name', 100), email = str('email', 200), subject = str('subject', 150), message = str('message', 5000)
  if (!name || !message || message.length < 10) return NextResponse.json({ error: 'Please write your name and a message of at least 10 characters.' }, { status: 400 })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Please enter a valid email address so we can reply.' }, { status: 400 })
  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
  const now = Date.now()
  const times = (recent.get(ip) ?? []).filter(t => now - t < WINDOW)
  if (times.length >= LIMIT) return NextResponse.json({ error: 'You have sent several messages already. Please try again later.' }, { status: 429 })
  recent.set(ip, [...times, now])
  try {
    await sendContactEmail(name, email, subject, message)
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Contact form failed', error)
    const text = error instanceof MailNotConfigured ? 'The contact form is not set up yet. Please reach us on Facebook or YouTube for now.' : 'Your message could not be sent. Please try again in a minute.'
    return NextResponse.json({ error: text }, { status: 500 })
  }
}
export const dynamic = 'force-dynamic'

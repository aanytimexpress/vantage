'use client'

import { useState } from 'react'

export default function ContactForm() {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState('')
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setState('sending'); setError('')
    try {
      const res = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(form)) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Your message could not be sent.')
      setState('sent')
    } catch (err) { setError((err as Error).message); setState('idle') }
  }
  if (state === 'sent') return <p className="contact-note" role="status">Thank you. Your message was sent, and we will reply to your email address.</p>
  return <form className="contact-form" onSubmit={submit}>
    <label>Your name<input name="name" required maxLength={100} autoComplete="name" /></label>
    <label>Email address<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
    <label>Subject<input name="subject" maxLength={150} /></label>
    <label>Message<textarea name="message" required minLength={10} maxLength={5000} /></label>
    <label className="contact-hp" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
    {error && <p className="contact-note" role="alert">{error}</p>}
    <div><button className="btn primary" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send message'}</button></div>
  </form>
}

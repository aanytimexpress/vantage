'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, MailCheck, User } from 'lucide-react'
import AuthShell from '@/components/AuthShell'

type Mode = 'signin' | 'signup' | 'reset' | 'sent'

// How strong a new password looks: length plus a mix of letters, numbers and symbols (0-4).
function strength(pw: string) {
  if (!pw) return 0
  let s = pw.length >= 8 ? 1 : 0
  if (pw.length >= 12) s++
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++
  return Math.min(4, s)
}
const STRENGTH = ['Too short', 'Weak', 'Fair', 'Good', 'Strong']

// Sign in or create an account with email and password (Firebase). New accounts confirm their email first.
// Afterwards, people land back on the page they wanted.
export default function LoginPage() {
  const [mode, setMode] = useState<Mode>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [unverified, setUnverified] = useState(false)
  const [next, setNext] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [noPassword, setNoPassword] = useState(false)

  useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    const target = p.get('next')
    if (target && target.startsWith('/') && !target.startsWith('//')) setNext(target)
    if (p.get('verified')) setInfo('Your email is confirmed. Sign in to continue.')
    if (p.get('mode') === 'signup') setMode('signup')
    fetch('/api/auth/email').then(r => r.json()).then(d => setEnabled(Boolean(d.enabled))).catch(() => {})
  }, [])

  const go = (m: Mode) => { setMode(m); setError(''); setInfo(''); setUnverified(false); setShow(false); setNoPassword(false) }
  const send = async (action: string) => {
    setBusy(true); setError(''); setInfo('')
    try {
      const r = await fetch('/api/auth/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, email, password, name, next }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error ?? 'That didn’t work. Try again.'); setUnverified(d.code === 'unverified'); return }
      if (action === 'signin') { window.location.href = d.next ?? '/'; return }
      setUnverified(false)
      if (action === 'signup') { setPassword(''); setMode('sent'); return }
      setInfo(d.message ?? 'Done.'); setNoPassword(d.code === 'no_password')
    } catch { setError('Could not reach the server. Check your connection and try again.') } finally { setBusy(false) }
  }
  const submit = (e: React.FormEvent) => { e.preventDefault(); send(mode) }
  const score = strength(password)

  if (mode === 'sent') return <AuthShell>
    <div className="a2-done">
      <span className="a2-done-icon"><MailCheck size={26} /></span>
      <h1>Check your inbox</h1>
      <p className="a2-sub">We sent a confirmation link to <strong>{email}</strong>.</p>
      <ol className="a2-steps">
        <li><b>1</b><span>Open the email from BAPPI <small>(check Spam or Promotions too)</small></span></li>
        <li><b>2</b><span>Click <em>Confirm email</em></span></li>
        <li><b>3</b><span>Come back here and sign in</span></li>
      </ol>
      {error && <p className="a2-alert bad" role="alert"><AlertCircle size={16} /> {error}</p>}
      {info && <p className="a2-alert ok" role="status"><CheckCircle2 size={16} /> {info}</p>}
      <button className="a2-btn" onClick={() => go('signin')}>Go to sign in <ArrowRight size={16} /></button>
      <p className="a2-foot">Didn’t get it? Sign in with your password and we’ll offer to send it again.</p>
    </div>
  </AuthShell>

  return <AuthShell>
    <header className="a2-head">
      <h1>{mode === 'signin' ? 'Welcome back' : mode === 'signup' ? 'Create your free account' : 'Reset your password'}</h1>
      <p className="a2-sub">{mode === 'signin' ? 'Sign in to use the AI tools and your dashboard.' : mode === 'signup' ? 'It takes a minute. No card, no cost.' : 'Enter your email and we’ll send you a link to choose a new password.'}</p>
    </header>

    {mode !== 'reset' && <div className="a2-tabs" role="tablist">
      <button type="button" role="tab" aria-selected={mode === 'signin'} className={mode === 'signin' ? 'on' : ''} onClick={() => go('signin')}>Sign in</button>
      <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'on' : ''} onClick={() => go('signup')}>Create account</button>
    </div>}

    {!enabled && <p className="a2-alert bad" role="alert"><AlertCircle size={16} /> Sign-in is being set up. Please try again a little later.</p>}
    {error && <p className="a2-alert bad" role="alert"><AlertCircle size={16} /> {error}</p>}
    {info && <p className="a2-alert ok" role="status"><CheckCircle2 size={16} /> {info}</p>}

    <form className="a2-form" onSubmit={submit}>
      {mode === 'signup' && <label className="a2-field"><span>Full name</span>
        <span className="a2-input"><User size={16} aria-hidden="true" /><input value={name} onChange={e => setName(e.target.value)} autoComplete="name" placeholder="Your name" required minLength={2} maxLength={80} /></span></label>}
      <label className="a2-field"><span>Email</span>
        <span className="a2-input"><Mail size={16} aria-hidden="true" /><input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" required /></span></label>
      {mode !== 'reset' && <label className="a2-field"><span className="a2-label-row">Password{mode === 'signin' && <button type="button" className="a2-link" onClick={() => go('reset')}>Forgot password?</button>}</span>
        <span className="a2-input"><Lock size={16} aria-hidden="true" />
          <input type={show ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'} required minLength={mode === 'signup' ? 8 : 1} />
          <button type="button" className="a2-eye" onClick={() => setShow(v => !v)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
        </span>
        {mode === 'signup' && password && <span className={`a2-meter s${score}`} aria-live="polite"><i /><i /><i /><i /><em>{STRENGTH[score]}</em></span>}
      </label>}

      <button className="a2-btn" disabled={busy || !enabled}>{busy ? <Loader2 className="spin" size={17} aria-hidden="true" /> : null}{mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}{!busy && <ArrowRight size={16} aria-hidden="true" />}</button>
      {unverified && <button type="button" className="a2-btn ghost" disabled={busy} onClick={() => send('resend')}><MailCheck size={16} /> Send the confirmation email again</button>}
      {mode === 'signup' && <p className="a2-fine">By creating an account you agree to the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy policy</Link>. We’ll email you a link to confirm your address.</p>}
      {mode === 'reset' && noPassword && <button type="button" className="a2-btn ghost" onClick={() => go('signup')}>Create account with this email <ArrowRight size={16} /></button>}
      {mode === 'reset' && <button type="button" className="a2-link center" onClick={() => go('signin')}><ArrowLeft size={14} /> Back to sign in</button>}
    </form>

    {mode !== 'reset' && <>
      <p className="a2-or"><span>or</span></p>
      <a className="a2-btn ghost" href="/"><Eye size={16} aria-hidden="true" /> Continue as guest</a>
      <p className="a2-fine a2-guest-note">Most tools work without an account. AI metadata and your dashboard need a free one.</p>
    </>}
    {mode !== 'reset' && <p className="a2-switch">{mode === 'signin' ? <>New to BAPPI? <button type="button" className="a2-link" onClick={() => go('signup')}>Create a free account</button></> : <>Already have an account? <button type="button" className="a2-link" onClick={() => go('signin')}>Sign in</button></>}</p>}
  </AuthShell>
}

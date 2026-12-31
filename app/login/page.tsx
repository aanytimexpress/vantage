'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { AlertCircle } from '@/components/icons/AlertCircle'
import { ArrowLeft } from '@/components/icons/ArrowLeft'
import { ArrowRight } from '@/components/icons/ArrowRight'
import { CheckCircle2 } from '@/components/icons/CheckCircle2'
import { Eye } from '@/components/icons/Eye'
import { EyeOff } from '@/components/icons/EyeOff'
import { Loader2 } from 'lucide-react'
import { Lock } from '@/components/icons/Lock'
import { Mail } from '@/components/icons/Mail'
import { MailCheck } from '@/components/icons/MailCheck'
import { User } from '@/components/icons/User'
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
// What went wrong on the way back from Google (?error=… set by the callback).
const GOOGLE_ERRORS: Record<string, string> = {
  cancelled: 'Google sign-in was cancelled. Try again, or use your email.',
  expired: 'That took too long. Press Continue with Google again.',
  closed: 'New accounts are closed right now. Ask the admin to add your email.',
  blocked: 'This account has been blocked. Contact the admin.',
  not_configured: 'Google sign-in isn’t available right now. Use your email instead.',
  busy: 'Too many new accounts from this connection right now. Please try again in an hour.',
}
const GoogleLogo = () => <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>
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
  const [google, setGoogle] = useState(true)
  const [toGoogle, setToGoogle] = useState(false)

  useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    const target = p.get('next')
    if (target && target.startsWith('/') && !target.startsWith('//')) setNext(target)
    const problem = p.get('error')
    if (problem) setError(GOOGLE_ERRORS[problem] ?? 'Google sign-in didn’t work. Try again, or use your email.')
    // Coming back with the browser's Back button shows the page as it was left: the button must work again.
    const back = () => setToGoogle(false)
    window.addEventListener('pageshow', back)
    if (p.get('verified')) setInfo('Your email is confirmed. Sign in to continue.')
    if (p.get('mode') === 'signup') setMode('signup')
    fetch('/api/auth/email').then(r => r.json()).then(d => { setEnabled(Boolean(d.enabled)); setGoogle(Boolean(d.google)) }).catch(() => {})
    return () => window.removeEventListener('pageshow', back)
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

    {mode !== 'reset' && google && <>
      <a className={`a2-google${toGoogle ? ' busy' : ''}`} href={`/api/auth/google${next ? `?next=${encodeURIComponent(next)}` : ''}`} onClick={() => setToGoogle(true)}>{toGoogle ? <Loader2 className="spin" size={20} aria-hidden="true" /> : <GoogleLogo />} {toGoogle ? 'Opening Google…' : 'Continue with Google'}</a>
      <p className="a2-or tight"><span>or use your email</span></p>
    </>}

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
      <a className="a2-btn ghost a2-guest" href="/"><Eye size={16} aria-hidden="true" /> Continue as guest</a>
      <p className="a2-fine a2-guest-note">Most tools work without an account. AI metadata and your dashboard need a free one.</p>
    </>}
    {mode !== 'reset' && <p className="a2-switch">{mode === 'signin' ? <>New to BAPPI? <button type="button" className="a2-link" onClick={() => go('signup')}>Create a free account</button></> : <>Already have an account? <button type="button" className="a2-link" onClick={() => go('signin')}>Sign in</button></>}</p>}
  </AuthShell>
}

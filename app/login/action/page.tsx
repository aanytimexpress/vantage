'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { AlertCircle } from '@/components/icons/AlertCircle'
import { ArrowRight } from '@/components/icons/ArrowRight'
import { CheckCircle2 } from '@/components/icons/CheckCircle2'
import { Eye } from '@/components/icons/Eye'
import { EyeOff } from '@/components/icons/EyeOff'
import { KeyRound } from '@/components/icons/KeyRound'
import { Loader2 } from 'lucide-react'
import { Lock } from '@/components/icons/Lock'
import { XCircle } from '@/components/icons/XCircle'
import AuthShell from '@/components/AuthShell'

// Where the links in BAPPI account emails land: confirms an email, or lets people pick a new password.
type State = { kind: 'loading' } | { kind: 'verified'; email: string } | { kind: 'reset'; email: string } | { kind: 'reset-done' } | { kind: 'error'; message: string }

export default function EmailAction() {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const post = async (body: Record<string, string>) => {
    const r = await fetch('/api/auth/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'link@bappi.online', ...body }) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error ?? 'That didn’t work.')
    return d as { email?: string }
  }
  useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    const mode = p.get('mode'), oob = p.get('oobCode') ?? ''
    setCode(oob)
    history.replaceState(null, '', '/login/action')
    if (!oob) { setState({ kind: 'error', message: 'This link is incomplete. Open it again from the email.' }); return }
    if (mode === 'verifyEmail') post({ action: 'verify-code', oobCode: oob }).then(d => setState({ kind: 'verified', email: d.email ?? '' })).catch(e => setState({ kind: 'error', message: e.message }))
    else if (mode === 'resetPassword') post({ action: 'check-reset', oobCode: oob }).then(d => setState({ kind: 'reset', email: d.email ?? '' })).catch(e => setState({ kind: 'error', message: e.message }))
    else setState({ kind: 'error', message: 'This link isn’t recognised.' })
  }, [])

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('')
    try { await post({ action: 'confirm-reset', oobCode: code, password }); setState({ kind: 'reset-done' }) }
    catch (err) { setError(err instanceof Error ? err.message : 'That didn’t work.') } finally { setBusy(false) }
  }

  return <AuthShell>
    <div className="a2-done">
      {state.kind === 'loading' && <>
        <span className="a2-done-icon"><Loader2 className="spin" size={26} /></span>
        <h1>One moment…</h1>
        <p className="a2-sub">Checking your link</p>
      </>}
      {state.kind === 'verified' && <>
        <span className="a2-done-icon ok"><CheckCircle2 size={28} /></span>
        <h1>Email confirmed</h1>
        <p className="a2-sub">{state.email ? <><strong>{state.email}</strong> is verified.</> : 'Your email is verified.'} You can sign in now.</p>
        <Link className="a2-btn" href="/login?verified=1">Go to sign in <ArrowRight size={16} /></Link>
      </>}
      {state.kind === 'reset' && <>
        <span className="a2-done-icon"><KeyRound size={26} /></span>
        <h1>Choose a new password</h1>
        <p className="a2-sub">For <strong>{state.email}</strong></p>
        {error && <p className="a2-alert bad" role="alert"><AlertCircle size={16} /> {error}</p>}
        <form className="a2-form" onSubmit={save}>
          <label className="a2-field"><span>New password</span>
            <span className="a2-input"><Lock size={16} aria-hidden="true" />
              <input type={show ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" placeholder="At least 8 characters" required minLength={8} autoFocus />
              <button type="button" className="a2-eye" onClick={() => setShow(v => !v)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </span></label>
          <button className="a2-btn" disabled={busy}>{busy ? <Loader2 className="spin" size={16} aria-hidden="true" /> : <KeyRound size={16} aria-hidden="true" />} Save new password</button>
        </form>
      </>}
      {state.kind === 'reset-done' && <>
        <span className="a2-done-icon ok"><CheckCircle2 size={28} /></span>
        <h1>Password changed</h1>
        <p className="a2-sub">Sign in with your new password.</p>
        <Link className="a2-btn" href="/login">Go to sign in <ArrowRight size={16} /></Link>
      </>}
      {state.kind === 'error' && <>
        <span className="a2-done-icon bad"><XCircle size={28} /></span>
        <h1>That link didn’t work</h1>
        <p className="a2-sub">{state.message}</p>
        <Link className="a2-btn" href="/login">Back to sign in <ArrowRight size={16} /></Link>
      </>}
    </div>
  </AuthShell>
}

'use client'

import Link from 'next/link'
import { useState } from 'react'
import { CheckCircle2 } from '@/components/icons/CheckCircle2'
import { Clock3 } from '@/components/icons/Clock3'
import { FolderOpen } from '@/components/icons/FolderOpen'
import { Layers } from '@/components/icons/Layers'
import { Loader2 } from 'lucide-react'
import { Lock } from '@/components/icons/Lock'
import { Send } from '@/components/icons/Send'
import { ShieldCheck } from '@/components/icons/ShieldCheck'
import { XCircle } from '@/components/icons/XCircle'

export type Access = 'admin' | 'approved' | 'pending' | 'rejected' | 'none'
export type GateState = { signedIn: boolean; access: Access; user?: { name: string; email: string } }
type State = GateState

// The request card on /batch for someone who can't use the tool yet: sign in, ask for access, or wait.
export default function BatchGate({ initial, onChange }: { initial: State; onChange?: (next: State) => void }) {
  const [state, setState] = useState(initial)
  return <Gate state={state} onSent={access => {
    if (access === 'approved' || access === 'admin') return window.location.reload()
    const next = { ...state, access }; setState(next); onChange?.(next)
  }} />
}

function Gate({ state, onSent }: { state: State; onSent: (access: Access) => void }) {
  const [name, setName] = useState(state.user?.name ?? '')
  const [email, setEmail] = useState(state.user?.email ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const send = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/batch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, email }) })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error ?? 'That didn’t work.')
      onSent(result.access)
    } catch (sendError) { setError(sendError instanceof Error ? sendError.message : 'That didn’t work.') }
    finally { setBusy(false) }
  }

  return <div className="batch-card">
    <span className="batch-eyebrow"><Layers size={14} aria-hidden="true" /> Batch</span>
    <h1>Adobe Stock Template CSV</h1>
    <p className="batch-lead">Drop your templates folder. The metadata form fills itself from your preview images, checks every cell against Adobe Stock’s rules, and gives you a CSV that uploads first time.</p>
    <ul className="batch-points">
      <li><FolderOpen size={16} aria-hidden="true" /> Works on a whole batch folder at once</li>
      <li><ShieldCheck size={16} aria-hidden="true" /> Your files never leave your computer</li>
      <li><Lock size={16} aria-hidden="true" /> Only approved accounts can use it</li>
    </ul>

    {!state.signedIn && <div className="batch-state">
      <p>Sign in or create an account first. Then you can ask for access here.</p>
      <Link className="btn primary" href="/login?next=%2Fbatch">Sign in to ask for access</Link>
    </div>}

    {state.signedIn && state.access === 'pending' && <div className="batch-state wait" role="status">
      <Clock3 size={20} aria-hidden="true" />
      <div><strong>Request sent</strong><p>Your request is waiting for approval. Come back to this page later; the tool opens here once you are approved.</p></div>
    </div>}

    {state.signedIn && (state.access === 'none' || state.access === 'rejected') && <form className="batch-form" onSubmit={send}>
      {state.access === 'rejected' && <div className="batch-state no"><XCircle size={20} aria-hidden="true" /><div><strong>Your last request was not approved</strong><p>You can send a new one.</p></div></div>}
      <h2>Request access</h2>
      <label className="field"><span>Name</span><input value={name} onChange={e => setName(e.target.value)} required minLength={2} maxLength={80} autoComplete="name" /></label>
      <label className="field"><span>Email address</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} required maxLength={200} autoComplete="email" /></label>
      {error && <p className="batch-error" role="alert">{error}</p>}
      <button className="btn primary" disabled={busy}>{busy ? <Loader2 className="spin" size={15} aria-hidden="true" /> : <Send size={15} aria-hidden="true" />} Send request</button>
    </form>}

    {state.signedIn && state.access === 'approved' && <p className="batch-state ok"><CheckCircle2 size={18} aria-hidden="true" /> You have access.</p>}
  </div>
}

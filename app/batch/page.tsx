'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Clock3, FolderOpen, Layers, Loader2, Lock, Send, ShieldCheck, XCircle } from 'lucide-react'
import './batch.css'

type Access = 'admin' | 'approved' | 'pending' | 'rejected' | 'none'
type State = { signedIn: boolean; access: Access; user?: { name: string; email: string } }

const TOOL = '/tools/adobe-stock-template-csv'

// Batch: everyone can see this page. Admins and accounts the super admin approved get the tool
// (Adobe Stock Template CSV) right here under the site header; signed-up accounts without access
// can ask for it with their name and email, and signed-out visitors are asked to sign in first.
export default function BatchPage() {
  const [state, setState] = useState<State | null>(null)
  const [failed, setFailed] = useState(false)

  const load = () => fetch('/api/batch', { cache: 'no-store' }).then(r => r.json()).then(d => { if (d.error) throw new Error(d.error); setState(d) }).catch(() => setFailed(true))
  useEffect(() => { load() }, [])

  if (failed) return <main className="batch-page"><div className="batch-card"><h1>Something went wrong</h1><p>Batch could not load. Refresh the page in a minute.</p></div></main>
  if (!state) return <main className="batch-page"><p className="batch-loading"><Loader2 className="spin" size={18} aria-hidden="true" /> Loading…</p></main>
  if (state.access === 'admin' || state.access === 'approved') return <BatchTool />
  return <main className="batch-page"><Gate state={state} onSent={access => setState({ ...state, access })} /></main>
}

function BatchTool() {
  const frame = useRef<HTMLIFrameElement>(null)
  // The tool has its own small header. Inside this page the site header is already there, so hide
  // it, and make its links open in the whole window instead of inside the frame.
  const tidy = () => {
    const doc = frame.current?.contentDocument
    if (!doc) return
    if (!doc.getElementById('batch-embed-style')) {
      const style = doc.createElement('style')
      style.id = 'batch-embed-style'
      style.textContent = '.site-top{display:none!important}'
      doc.head.appendChild(style)
    }
    doc.querySelectorAll('a[href]').forEach(a => { if (!(a as HTMLAnchorElement).pathname.startsWith(TOOL)) a.setAttribute('target', '_top') })
    // A signed-out or not-approved visit inside the frame lands on /batch or /login: show it full window.
    const path = frame.current?.contentWindow?.location.pathname ?? ''
    if (path && !path.startsWith(TOOL)) window.location.href = path
  }
  return <main className="batch-tool">
    <iframe ref={frame} src={TOOL} title="Batch: Adobe Stock Template CSV" onLoad={tidy} allow="clipboard-read; clipboard-write" />
  </main>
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

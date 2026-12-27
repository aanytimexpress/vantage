'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check } from '@/components/icons/Check'
import { Layers } from '@/components/icons/Layers'
import { Loader2 } from 'lucide-react'
import { Plus } from '@/components/icons/Plus'
import { Trash2 } from '@/components/icons/Trash2'
import { X } from '@/components/icons/X'

type Request = { userId: number; name: string; email: string; status: 'pending' | 'approved' | 'rejected'; accountName: string; accountEmail: string; requestedAt: string; decidedAt: string | null; decidedBy: string | null }

const when = (iso: string | null) => iso ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Dhaka' }).format(new Date(iso)) : ''
const call = async (url: string, method: string, body?: unknown) => {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error ?? 'That didn’t work.')
  return result
}

// Admin panel → Batch access. Requests from /batch, newest first; pending ones on top.
export default function BatchAccessAdmin({ isSuper }: { isSuper: boolean }) {
  const [list, setList] = useState<Request[] | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [email, setEmail] = useState('')

  const load = useCallback(() => call('/api/admin/batch', 'GET').then(d => setList(d.requests ?? [])).catch(e => { setError(e.message); setList([]) }), [])
  useEffect(() => { load() }, [load])

  const run = async (key: string, job: () => Promise<unknown>) => {
    setBusy(key); setError('')
    try { await job(); await load() } catch (e) { setError(e instanceof Error ? e.message : 'That didn’t work.') } finally { setBusy('') }
  }
  const decide = (r: Request, status: 'approved' | 'rejected') => run(`${status}-${r.userId}`, () => call('/api/admin/batch', 'PATCH', { userId: r.userId, status }))
  const remove = (r: Request) => { if (confirm(`Take Batch access away from ${r.accountName}? They can ask again later.`)) run(`del-${r.userId}`, () => call(`/api/admin/batch?userId=${r.userId}`, 'DELETE')) }
  const add = (event: React.FormEvent) => { event.preventDefault(); run('add', async () => { await call('/api/admin/batch', 'POST', { email }); setEmail('') }) }

  const groups: [string, Request[]][] = [
    ['Waiting for approval', (list ?? []).filter(r => r.status === 'pending')],
    ['Has access', (list ?? []).filter(r => r.status === 'approved')],
    ['Turned down', (list ?? []).filter(r => r.status === 'rejected')],
  ]

  return <>
    <section className="head"><div><h1>Batch access</h1><p>Who can use Batch (Adobe Stock Template CSV). Everyone sees it in the header; only people approved here, and admins, can open the tool. {isSuper ? 'Approve or turn down requests, or give access to an account by email.' : 'Only the super admin can change who has access.'}</p></div></section>
    {error && <div className="alert" role="alert"><div><strong>That didn’t work</strong><p>{error}</p></div><button className="x" onClick={() => setError('')} aria-label="Dismiss"><X size={16} /></button></div>}
    {isSuper && <section className="adm-box adm-form">
      <h2><Plus size={17} /> Give access</h2>
      <form className="team-bar" style={{ padding: 0 }} onSubmit={add}>
        <label className="field" style={{ flex: '1 1 260px' }}><span>Email of a signed-up account</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="name@example.com" /></label>
        <button className="btn primary" disabled={busy === 'add'} style={{ alignSelf: 'end' }}>{busy === 'add' ? <Loader2 className="spin" size={15} /> : <Check size={15} />} Give access</button>
      </form>
    </section>}
    {list === null ? <p className="admin-empty"><Loader2 className="spin" size={18} aria-hidden="true" /> Loading…</p>
      : groups.map(([title, rows]) => <section key={title} className="adm-box">
        <h2><Layers size={17} /> {title} · {rows.length}</h2>
        {!rows.length ? <p className="admin-empty" style={{ margin: 0 }}>Nobody.</p> : <div style={{ display: 'grid', gap: 8 }}>
          {rows.map(r => <div key={r.userId} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 8, background: 'var(--bg-3)' }}>
            <div style={{ flex: '1 1 260px', minWidth: 0 }}>
              <strong style={{ color: 'var(--head)' }}>{r.name}</strong> <span style={{ color: 'var(--muted)' }}>· {r.email}</span>
              <div style={{ color: 'var(--faint)', fontSize: 13 }}>
                Account: {r.accountName} ({r.accountEmail}) · asked {when(r.requestedAt)}{r.decidedAt ? ` · ${r.status === 'approved' ? 'approved' : 'turned down'} by ${r.decidedBy ?? '—'} ${when(r.decidedAt)}` : ''}
              </div>
            </div>
            {isSuper && <div className="team-actions">
              {r.status !== 'approved' && <button className="btn primary" disabled={!!busy} onClick={() => decide(r, 'approved')}>{busy === `approved-${r.userId}` ? <Loader2 className="spin" size={15} /> : <Check size={15} />} Approve</button>}
              {r.status === 'pending' && <button className="btn ghost" disabled={!!busy} onClick={() => decide(r, 'rejected')}>{busy === `rejected-${r.userId}` ? <Loader2 className="spin" size={15} /> : <X size={15} />} Turn down</button>}
              {r.status !== 'pending' && <button className="btn danger" disabled={!!busy} onClick={() => remove(r)} title="Remove">{busy === `del-${r.userId}` ? <Loader2 className="spin" size={15} /> : <Trash2 size={15} />} Remove</button>}
            </div>}
          </div>)}
        </div>}
      </section>)}
  </>
}

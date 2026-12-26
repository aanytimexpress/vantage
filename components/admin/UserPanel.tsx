'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { X } from '@/components/icons/X'
import { Face } from '@/components/LiveUsers'
import { AreaChart, Bars } from './Charts'
import { ago } from './live'

export type Activity = {
  user: { id: number; name: string; email: string; role: string; status: string; createdAt: string | null; lastLoginAt: string | null; avatarUrl: string | null } | null
  totals: { runs: number; items: number; opens: number; ai: number; views: number; tools: number; firstTool: string | null }
  perTool: { id: string; name: string; opens: number; runs: number; items: number; last: string | null }[]
  series: { day: string; runs: number; ai: number; views: number }[]
  recent: { at: string; text: string; kind: string }[]
}
const roleName: Record<string, string> = { super_admin: 'Super admin', admin: 'Admin', user: 'Member' }

// Everything one account did on the site, opened from the dashboard or the Accounts list.
export default function UserPanel({ id, onClose }: { id: number; onClose: () => void }) {
  const [data, setData] = useState<Activity | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  // The parent may hand a new onClose on every render (the dashboard re-renders every second for its
  // "updated 3s ago" line). Keeping it in a ref means only a new account (or Try again) starts a new load,
  // instead of the panel throwing away its answer and starting over every second.
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose }, [onClose])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current() }
    document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc)
  }, [])
  useEffect(() => {
    setData(null); setError('')
    const ctl = new AbortController()
    let timedOut = false
    const timer = setTimeout(() => { timedOut = true; ctl.abort() }, 20000)
    fetch(`/api/admin/user-stats?id=${id}`, { cache: 'no-store', signal: ctl.signal })
      .then(async r => {
        const d = await r.json().catch(() => null)
        if (!r.ok || !d) throw new Error(d?.error || `The numbers could not be loaded (error ${r.status}).`)
        setData(d)
      })
      .catch(e => {
        if (ctl.signal.aborted && !timedOut) return
        setError(timedOut ? 'This is taking too long. Try again.' : e instanceof Error && e.message ? e.message : 'Could not load.')
      })
      .finally(() => clearTimeout(timer))
    return () => { clearTimeout(timer); ctl.abort() }
  }, [id, attempt])
  const u = data?.user
  return <>
    <button className="up-scrim" aria-label="Close" onClick={onClose} />
    <aside className="up" role="dialog" aria-modal="true" aria-label="Account activity">
      <div className="up-head">
        {u ? <Face name={u.name} avatarUrl={u.avatarUrl} size={46} /> : null}
        <div><h2>{u?.name ?? 'Account'}</h2>{u && <p>{u.email} · {roleName[u.role] ?? u.role}{u.status === 'blocked' ? ' · blocked' : ''}</p>}</div>
        <button className="ash-icon" onClick={onClose} aria-label="Close"><X size={18} /></button>
      </div>
      {error && <p className="lv-err">{error} <button className="btn ghost sm" onClick={() => setAttempt(n => n + 1)}>Try again</button></p>}
      {!data && !error && <p className="lv-empty"><Loader2 className="spin" size={16} /> Loading…</p>}
      {data && <>
        <div className="up-facts">
          <div><span>Tool runs</span><strong>{data.totals.runs}</strong></div>
          <div><span>AI metadata</span><strong>{data.totals.ai}</strong></div>
          <div><span>Page views</span><strong>{data.totals.views}</strong></div>
          <div><span>Files processed</span><strong>{data.totals.items}</strong></div>
          <div><span>Tools used</span><strong>{data.totals.tools}</strong></div>
          <div><span>Tools opened</span><strong>{data.totals.opens}</strong></div>
        </div>
        <ul className="up-meta">
          <li>Joined <b>{u?.createdAt ? new Date(u.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</b></li>
          <li>Last sign-in <b>{ago(u?.lastLoginAt)}</b></li>
          {data.totals.firstTool && <li>First tool use <b>{ago(data.totals.firstTool)}</b></li>}
        </ul>
        <h3>Last 30 days</h3>
        <AreaChart days={data.series.map(s => s.day)} height={170} lines={[
          { key: 'runs', label: 'Tool runs', color: 'var(--blurple)', values: data.series.map(s => s.runs) },
          { key: 'ai', label: 'AI metadata', color: '#a855f7', values: data.series.map(s => s.ai) },
          { key: 'views', label: 'Page views', color: 'var(--green)', values: data.series.map(s => s.views) },
        ]} />
        <h3>Tools used</h3>
        {data.perTool.length ? <Bars rows={data.perTool.map(t => ({ label: t.name, value: t.opens, sub: `${t.runs} runs` }))} /> : <p className="lv-empty">No tool use yet.</p>}
        <h3>Recent activity</h3>
        {data.recent.length ? <ul className="lv-feed">{data.recent.map((r, i) => <li key={i}><span className="dot" style={{ ['--fc' as string]: r.kind === 'fail' ? 'var(--red)' : r.kind === 'ai' ? '#a855f7' : 'var(--blurple)' }}>•</span><span>{r.text}</span><time>{ago(r.at)}</time></li>)}</ul> : <p className="lv-empty">Nothing yet.</p>}
      </>}
    </aside>
  </>
}

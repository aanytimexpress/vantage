'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check } from '@/components/icons/Check'
import { X } from '@/components/icons/X'
import { Search } from '@/components/icons/Search'
import { Download } from '@/components/icons/Download'
import { RefreshCw } from '@/components/icons/RefreshCw'
import { Gift } from '@/components/icons/Gift'
import { Copy } from '@/components/icons/Copy'
import { Crown } from '@/components/icons/Crown'
import { Clock } from '@/components/icons/Clock'
import { Users } from '@/components/icons/Users'
import { Wallet } from '@/components/icons/Wallet'
import { Monitor } from '@/components/icons/Monitor'
import { Hourglass } from '@/components/icons/Hourglass'
import { Trash2 } from '@/components/icons/Trash2'
import { RotateCcw } from '@/components/icons/RotateCcw'
import { Ban } from '@/components/icons/Ban'
import { Phone } from '@/components/icons/Phone'
import { Mail } from '@/components/icons/Mail'
import { StickyNote } from '@/components/icons/StickyNote'
import { Activity } from '@/components/icons/Activity'
import '@/app/reelfly/reelfly.css'

type Order = { id: string; iid: string; email: string | null; amount: string; status: 'pending' | 'paid' | 'failed'; payment_ref: string | null; method: string; payer: string | null; buyer_name: string | null; created_at: string; paid_at: string | null; note: string | null; admin_note: string | null; devices: string }
type License = { iid: string; order_id: string; created_at: string; revoked: boolean; label: string | null; last_seen: string | null; version: string | null }
type Install = { iid: string; first_seen: string; last_seen: string; trial_started_at: string | null; version: string | null; pings: number; premium: boolean }
type Event = { id: number; order_id: string | null; kind: string; data: string; created_at: string }
type Stats = Record<string, string | number>
type Data = { orders: Order[]; licenses: License[]; installs: Install[]; events: Event[]; stats: Stats; price: number; trialMinutes: number }
type View = 'pending' | 'paid' | 'failed' | 'all' | 'users' | 'installs' | 'activity'

const n = (v: unknown) => Number(v ?? 0)
const taka = (v: unknown) => '৳' + n(v).toLocaleString('en-IN')
const isTest = (o: { iid: string }) => o.iid.startsWith('test-')
function ago(s: string | null) {
  if (!s) return '—'
  const d = (Date.now() - new Date(s).getTime()) / 1000
  if (d < 60) return 'just now'
  if (d < 3600) return Math.floor(d / 60) + ' min ago'
  if (d < 86400) return Math.floor(d / 3600) + ' h ago'
  if (d < 86400 * 30) return Math.floor(d / 86400) + ' d ago'
  return new Date(s).toLocaleDateString()
}
const full = (s: string | null) => s ? new Date(s).toLocaleString() : '—'
const initials = (name: string | null, email: string | null) => ((name || email || '?').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2) || '?').toUpperCase()
const hue = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h }
const shortId = (iid: string) => iid.length > 14 ? iid.slice(0, 8) + '…' + iid.slice(-4) : iid
const STATUS: Record<string, string> = { pending: 'Waiting', paid: 'Premium', failed: 'Rejected' }

function csv(rows: (string | number | null)[][]) {
  return rows.map((r) => r.map((c) => { const s = String(c ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s }).join(',')).join('\n')
}

// ReelFly Premium: payments to approve, Premium users and their devices, installs and free trials.
export default function ReelFlyManager({ embedded = false }: { embedded?: boolean }) {
  const [data, setData] = useState<Data | null>(null)
  const [err, setErr] = useState('')
  const [view, setView] = useState<View>('pending')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState('')
  const [open, setOpen] = useState<Order | null>(null)
  const [grant, setGrant] = useState(false)
  const [toast, setToast] = useState('')
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await fetch('/api/reelfly/admin', { cache: 'no-store' })
      const d = await r.json()
      if (!r.ok) { setErr(d.error || 'Could not load. Sign in with your super admin account.'); return }
      setErr(''); setData(d)
    } catch { setErr('Could not load. Check your connection.') } finally { setLoading(false) }
  }, [])
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t) }, [load])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t) }, [toast])
  useEffect(() => { if (open && data) setOpen(data.orders.find((o) => o.id === open.id) || null) }, [data]) // eslint-disable-line react-hooks/exhaustive-deps

  async function post(body: Record<string, unknown>) {
    const r = await fetch('/api/reelfly/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error || 'Failed')
    return d
  }
  async function act(action: string, o: Order) {
    const who = `${o.buyer_name || 'this buyer'} (TrxID ${o.payment_ref || '—'})`
    if (action === 'approve' && !confirm(`Approve ${who}?\n\nFirst check in your bKash app that ${taka(o.amount)} with this TrxID really arrived.`)) return
    if (action === 'reject' && !confirm(`Reject ${who}? The money did not arrive.`)) return
    if (action === 'revoke' && !confirm(`Remove Premium from ${who} on all devices?`)) return
    setBusy(o.id)
    try { await post({ action, id: o.id }); setToast({ approve: '✓ Approved — ReelFly unlocks for them by itself', reject: 'Rejected', revoke: 'Premium removed', restore: '✓ Premium restored' }[action] || 'Done') }
    catch (e) { alert((e as Error).message) }
    setBusy(''); load()
  }
  const copy = (t: string) => { navigator.clipboard?.writeText(t).then(() => setToast('Copied ' + t)) }

  const orders = useMemo(() => (data?.orders ?? []).filter((o) => o.status !== 'pending' || o.method === 'bangla_qr'), [data])
  const q = query.trim().toLowerCase()
  const match = (...f: (string | null | undefined)[]) => !q || f.some((x) => x && x.toLowerCase().includes(q))
  const count = (s: string) => orders.filter((o) => o.status === s && !isTest(o)).length
  const shown = orders.filter((o) => (view === 'all' || o.status === view) && match(o.buyer_name, o.email, o.payer, o.payment_ref, o.id, o.iid))
  const devicesOf = (id: string) => (data?.licenses ?? []).filter((l) => l.order_id === id && !l.revoked)
  const users = orders.filter((o) => o.status === 'paid' && match(o.buyer_name, o.email, o.payer, o.payment_ref, o.id, o.iid))
  const installs = (data?.installs ?? []).filter((i) => match(i.iid, i.version))
  const trialMs = (data?.trialMinutes ?? 15) * 60000
  const trialState = (i: Install) => i.premium ? 'premium' : !i.trial_started_at ? 'new' : Date.now() - new Date(i.trial_started_at).getTime() < trialMs ? 'trial' : 'ended'

  function exportCsv() {
    const rows: (string | number | null)[][] = [['Order', 'Date', 'Name', 'Phone', 'Email', 'TrxID', 'Amount', 'Status', 'Paid at', 'Devices', 'Method', 'Install ID', 'Note']]
    for (const o of orders) rows.push([o.id, o.created_at, o.buyer_name, o.payer, o.email, o.payment_ref, n(o.amount), STATUS[o.status], o.paid_at, n(o.devices), o.method, o.iid, o.admin_note])
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['﻿' + csv(rows)], { type: 'text/csv' }))
    a.download = `reelfly-premium-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
  }

  const s = data?.stats ?? {}
  const tabs: [View, string, number | null][] = [
    ['pending', 'Waiting', count('pending')], ['paid', 'Approved', count('paid')], ['failed', 'Rejected', count('failed')], ['all', 'All payments', orders.length],
    ['users', 'Premium users', n(s.paid)], ['installs', 'Installs & trials', n(s.installs)], ['activity', 'Activity', null],
  ]

  const body = <div className="rfa">
    {!embedded && <h1 className="rfa-title">ReelFly Premium</h1>}
    {err && <p className="rf-msg">{err}</p>}

    <div className="rfa-kpis">
      <Kpi icon={<Clock size={18} />} tone="amber" label="Waiting for approval" value={count('pending')} sub={count('pending') ? 'Check the TrxID in bKash' : 'All caught up'} onClick={() => setView('pending')} />
      <Kpi icon={<Crown size={18} />} tone="gold" label="Premium users" value={n(s.paid)} sub={`${n(s.devices)} devices · ${n(s.today)} today`} onClick={() => setView('users')} />
      <Kpi icon={<Wallet size={18} />} tone="green" label="Revenue" value={taka(s.revenue)} sub={`${taka(s.revenue30)} in 30 days`} />
      <Kpi icon={<Hourglass size={18} />} tone="blue" label="Free trials" value={n(s.trialing)} sub={`${n(s.trials)} started · ${n(s.installs)} installs`} onClick={() => setView('installs')} />
    </div>

    <div className="rfa-bar">
      <div className="rfa-seg" role="tablist">
        {tabs.map(([k, label, c]) => <button key={k} role="tab" aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>
          {label}{c !== null && <span className={k === 'pending' && c > 0 ? 'hot' : ''}>{c}</span>}</button>)}
      </div>
      <div className="rfa-tools">
        <label className="rfa-search"><Search size={15} /><input placeholder="Search name, phone, email, TrxID…" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <button className="rfa-btn" onClick={() => setGrant(true)} title="Give Premium by hand"><Gift size={15} />Give Premium</button>
        <button className="rfa-btn ghost" onClick={exportCsv} title="Download all payments as CSV"><Download size={15} />CSV</button>
        <button className="rfa-btn ghost icon" onClick={load} title="Refresh" aria-label="Refresh"><RefreshCw size={15} className={loading ? 'spin' : ''} /></button>
      </div>
    </div>

    <div className="rfa-panel">
      {(view === 'pending' || view === 'paid' || view === 'failed' || view === 'all') && <>
        {shown.length ? <table className="rfa-table">
          <thead><tr><th>Buyer</th><th>Contact</th><th>TrxID</th><th>Amount</th><th>Status</th><th>When</th><th className="r">Action</th></tr></thead>
          <tbody>{shown.map((o) => <tr key={o.id} className={isTest(o) ? 'test' : ''} onClick={() => setOpen(o)}>
            <td><div className="rfa-who"><Avatar o={o} /><div><b>{o.buyer_name || 'No name'}</b><small>{o.method === 'manual' ? 'Given by hand' : o.method === 'bdgate' ? 'BDGate' : 'Bangla QR'}{isTest(o) ? ' · test' : ''}{o.admin_note ? ' · 📝' : ''}</small></div></div></td>
            <td><div className="rfa-contact">{o.payer && <a href={`tel:${o.payer}`} onClick={(e) => e.stopPropagation()}><Phone size={12} />{o.payer}</a>}{o.email && <a href={`mailto:${o.email}`} onClick={(e) => e.stopPropagation()}><Mail size={12} />{o.email}</a>}{!o.payer && !o.email && '—'}</div></td>
            <td>{o.payment_ref ? <button className="rfa-trx" onClick={(e) => { e.stopPropagation(); copy(o.payment_ref!) }} title="Copy">{o.payment_ref}<Copy size={12} /></button> : '—'}</td>
            <td><b>{taka(o.amount)}</b></td>
            <td><span className={`rfa-chip ${o.status}`}>{STATUS[o.status]}</span>{o.status === 'paid' && <small className="rfa-dim"> {n(o.devices)} device{n(o.devices) === 1 ? '' : 's'}</small>}</td>
            <td title={full(o.created_at)}>{ago(o.created_at)}</td>
            <td className="r" onClick={(e) => e.stopPropagation()}>
              {o.status === 'pending' && <div className="rfa-acts"><button className="ok" disabled={busy === o.id} onClick={() => act('approve', o)}><Check size={14} />Approve</button><button className="no" disabled={busy === o.id} onClick={() => act('reject', o)}><X size={14} />Reject</button></div>}
              {o.status === 'failed' && <button className="rfa-link" disabled={busy === o.id} onClick={() => act('restore', o)}>Approve anyway</button>}
              {o.status === 'paid' && <button className="rfa-link" onClick={() => setOpen(o)}>Manage</button>}
            </td>
          </tr>)}</tbody>
        </table> : <Empty view={view} q={q} />}
      </>}

      {view === 'users' && (users.length ? <div className="rfa-users">{users.map((o) => {
        const devs = devicesOf(o.id)
        return <div key={o.id} className={'rfa-user' + (isTest(o) ? ' test' : '')} onClick={() => setOpen(o)}>
          <Avatar o={o} big />
          <div className="rfa-user-main"><b>{o.buyer_name || o.email || 'Premium user'}</b><small>{[o.payer, o.email].filter(Boolean).join(' · ') || shortId(o.iid)}</small>
            <div className="rfa-devs">{devs.map((d) => <span key={d.iid} title={d.iid}><Monitor size={11} />{shortId(d.iid)}{d.version ? ' · v' + d.version : ''}</span>)}{!devs.length && <span className="warn">no active device</span>}</div></div>
          <div className="rfa-user-side"><b>{taka(o.amount)}</b><small title={full(o.paid_at)}>since {ago(o.paid_at)}</small></div>
        </div>
      })}</div> : <Empty view={view} q={q} />)}

      {view === 'installs' && (installs.length ? <table className="rfa-table">
        <thead><tr><th>Install</th><th>Status</th><th>Trial started</th><th>Version</th><th>First seen</th><th>Last seen</th></tr></thead>
        <tbody>{installs.map((i) => { const st = trialState(i); return <tr key={i.iid} className="plain">
          <td><button className="rfa-trx" onClick={() => copy(i.iid)} title="Copy install ID (use it for “Give Premium”)">{shortId(i.iid)}<Copy size={12} /></button></td>
          <td><span className={`rfa-chip ${st}`}>{{ premium: 'Premium', new: 'Not used yet', trial: 'In free trial', ended: 'Trial ended' }[st]}</span></td>
          <td title={full(i.trial_started_at)}>{ago(i.trial_started_at)}</td><td>{i.version ? 'v' + i.version : '—'}</td>
          <td title={full(i.first_seen)}>{ago(i.first_seen)}</td><td title={full(i.last_seen)}>{ago(i.last_seen)}</td>
        </tr> })}</tbody>
      </table> : <Empty view={view} q={q} />)}

      {view === 'activity' && <ul className="rfa-log">{(data?.events ?? []).map((e) => <li key={e.id}><Activity size={13} /><b>{e.kind.replace(/_/g, ' ')}</b><span>{e.order_id}</span><small title={full(e.created_at)}>{ago(e.created_at)}</small></li>)}</ul>}
    </div>

    {open && <Drawer o={open} devices={devicesOf(open.id)} events={(data?.events ?? []).filter((e) => e.order_id === open.id)} busy={busy === open.id}
      onClose={() => setOpen(null)} onAct={(a) => act(a, open)} onCopy={copy}
      onNote={async (note) => { await post({ action: 'note', id: open.id, note }); setToast('Note saved'); load() }}
      onRemoveDevice={async (iid) => { if (!confirm('Remove Premium from this device?')) return; await post({ action: 'remove_device', id: open.id, iid }); setToast('Device removed'); load() }} />}
    {grant && <GrantForm price={data?.price ?? 50} onClose={() => setGrant(false)} onDone={() => { setGrant(false); setToast('✓ Premium given'); setView('users'); load() }} post={post} />}
    {toast && <div className="rfa-toast">{toast}</div>}
  </div>

  return embedded ? <div className="rf rf-embed">{body}</div> : <main className="home"><div className="rf" style={{ maxWidth: 1240 }}>{body}</div></main>
}

function Kpi({ icon, label, value, sub, tone, onClick }: { icon: React.ReactNode; label: string; value: React.ReactNode; sub: string; tone: string; onClick?: () => void }) {
  return <button type="button" className={`rfa-kpi ${tone}`} onClick={onClick} disabled={!onClick}>
    <span className="rfa-kpi-ico">{icon}</span><span className="rfa-kpi-label">{label}</span><b>{value}</b><small>{sub}</small>
  </button>
}
function Avatar({ o, big }: { o: Order; big?: boolean }) {
  return <span className={'rfa-av' + (big ? ' big' : '')} style={{ background: `hsl(${hue(o.buyer_name || o.email || o.id)} 60% 45%)` }}>{initials(o.buyer_name, o.email)}</span>
}
function Empty({ view, q }: { view: View; q: string }) {
  const t = q ? 'Nothing matches your search.' : view === 'pending' ? 'Nothing waiting — all caught up. 🎉' : view === 'users' ? 'No Premium users yet.' : view === 'installs' ? 'No installs reported yet. ReelFly 2.3 reports installs and free trials.' : 'No payments here yet.'
  return <div className="rfa-empty"><Users size={28} /><p>{t}</p></div>
}

function Drawer({ o, devices, events, busy, onClose, onAct, onCopy, onNote, onRemoveDevice }: {
  o: Order; devices: License[]; events: Event[]; busy: boolean; onClose: () => void; onAct: (a: string) => void; onCopy: (t: string) => void; onNote: (n: string) => void; onRemoveDevice: (iid: string) => void
}) {
  const [note, setNote] = useState(o.admin_note || '')
  useEffect(() => setNote(o.admin_note || ''), [o.id, o.admin_note])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  const row = (label: string, v: React.ReactNode) => <div className="rfa-kv"><span>{label}</span><div>{v || '—'}</div></div>
  return <div className="rfa-overlay" onClick={onClose}>
    <aside className="rfa-drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Order details">
      <header><Avatar o={o} big /><div><b>{o.buyer_name || 'No name'}</b><span className={`rfa-chip ${o.status}`}>{STATUS[o.status]}</span></div><button className="rfa-x" onClick={onClose} aria-label="Close"><X size={18} /></button></header>
      <div className="rfa-dbody">
        {o.status === 'pending' && <div className="rfa-callout">Open bKash → Statement and look for <b>{taka(o.amount)}</b> with TrxID <b>{o.payment_ref}</b>. If it is there, approve.</div>}
        <section>
          {row('Phone', o.payer && <a href={`tel:${o.payer}`}>{o.payer}</a>)}
          {row('Email', o.email && <a href={`mailto:${o.email}`}>{o.email}</a>)}
          {row('TrxID', o.payment_ref && <button className="rfa-trx" onClick={() => onCopy(o.payment_ref!)}>{o.payment_ref}<Copy size={12} /></button>)}
          {row('Amount', <b>{taka(o.amount)}</b>)}
          {row('Method', o.method === 'manual' ? 'Given by hand' : o.method === 'bdgate' ? 'BDGate checkout' : 'Bangla QR / bKash Send Money')}
          {row('Submitted', full(o.created_at))}
          {o.paid_at && row('Approved', full(o.paid_at))}
          {o.note && row('History', o.note)}
          {row('Order', <code>{o.id}</code>)}
          {row('Install ID', <button className="rfa-trx" onClick={() => onCopy(o.iid)}>{shortId(o.iid)}<Copy size={12} /></button>)}
        </section>
        <h4><Monitor size={14} /> Devices <small>{devices.length} of 3</small></h4>
        {devices.length ? <ul className="rfa-devlist">{devices.map((d) => <li key={d.iid}><Monitor size={14} /><div><b>{shortId(d.iid)}</b><small>added {ago(d.created_at)}{d.last_seen ? ' · seen ' + ago(d.last_seen) : ''}{d.version ? ' · v' + d.version : ''}</small></div>
          <button className="rfa-link danger" onClick={() => onRemoveDevice(d.iid)} title="Remove this device"><Trash2 size={14} /></button></li>)}</ul>
          : <p className="rfa-dim">{o.status === 'paid' ? 'No active device.' : 'Premium starts after approval.'}</p>}
        <h4><StickyNote size={14} /> Private note</h4>
        <textarea className="rfa-note" rows={3} placeholder="Only you see this (e.g. “paid from father’s number”)" value={note} onChange={(e) => setNote(e.target.value)} />
        {note !== (o.admin_note || '') && <button className="rfa-btn sm" onClick={() => onNote(note)}>Save note</button>}
        {!!events.length && <><h4><Activity size={14} /> History</h4><ul className="rfa-log small">{events.map((e) => <li key={e.id}><b>{e.kind.replace(/_/g, ' ')}</b><small title={full(e.created_at)}>{ago(e.created_at)}</small></li>)}</ul></>}
      </div>
      <footer>
        {o.status === 'pending' && <><button className="rfa-btn ok" disabled={busy} onClick={() => onAct('approve')}><Check size={15} />Approve</button><button className="rfa-btn no" disabled={busy} onClick={() => onAct('reject')}><Ban size={15} />Reject</button></>}
        {o.status === 'failed' && <button className="rfa-btn ok" disabled={busy} onClick={() => onAct('restore')}><RotateCcw size={15} />Approve anyway</button>}
        {o.status === 'paid' && <button className="rfa-btn no" disabled={busy} onClick={() => onAct('revoke')}><Ban size={15} />Remove Premium</button>}
      </footer>
    </aside>
  </div>
}

function GrantForm({ price, onClose, onDone, post }: { price: number; onClose: () => void; onDone: () => void; post: (b: Record<string, unknown>) => Promise<unknown> }) {
  const [f, setF] = useState({ iid: '', name: '', phone: '', email: '', amount: String(price), trx: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  async function save() {
    setBusy(true); setErr('')
    try { await post({ action: 'grant', ...f, amount: Number(f.amount) || 0 }); onDone() } catch (e) { setErr((e as Error).message) }
    setBusy(false)
  }
  return <div className="rfa-overlay center" onClick={onClose}>
    <div className="rfa-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Give Premium">
      <header><Gift size={18} /><b>Give Premium by hand</b><button className="rfa-x" onClick={onClose} aria-label="Close"><X size={18} /></button></header>
      <p className="rfa-dim">For a cash payment, a gift or a support case. You need the buyer’s ReelFly install ID — it is in the link of their Premium page (<code>?iid=…</code>) or in “Installs &amp; trials”.</p>
      <div className="rfa-form">
        <label className="wide">Install ID<input value={f.iid} onChange={set('iid')} placeholder="e.g. 3f2a9c1e-…" autoFocus /></label>
        <label>Name<input value={f.name} onChange={set('name')} /></label>
        <label>Phone<input value={f.phone} onChange={set('phone')} /></label>
        <label>Email<input value={f.email} onChange={set('email')} /></label>
        <label>Amount (৳)<input value={f.amount} onChange={set('amount')} inputMode="numeric" /></label>
        <label className="wide">TrxID (optional)<input value={f.trx} onChange={set('trx')} /></label>
      </div>
      {err && <p className="rf-msg">{err}</p>}
      <footer><button className="rfa-btn ghost" onClick={onClose}>Cancel</button><button className="rfa-btn ok" disabled={busy || f.iid.trim().length < 16} onClick={save}><Crown size={15} />Give Premium</button></footer>
    </div>
  </div>
}

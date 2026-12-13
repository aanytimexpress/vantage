'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import './notifications.css'
import { Bell, Check, CheckCircle2, Layers, Loader2, Megaphone, Sparkles, Trash2, UserPlus, X, XCircle } from 'lucide-react'

export type Note = { id: number; audience: 'all' | 'admins' | 'user'; kind: 'announcement' | 'new' | 'batch_request' | 'batch_decision'; title: string; body: string; link: string; createdAt: string; data: Record<string, unknown> }
export type Pending = { userId: number; name: string; email: string; accountName: string; requestedAt: string }
type Data = { notes: Note[]; seenAt: string | null; pending: Pending[]; signedIn: boolean; role: string | null }

const GUEST_SEEN = 'bappi-notes-seen'
const readGuestSeen = () => { try { return localStorage.getItem(GUEST_SEEN) } catch { return null } }
const writeGuestSeen = (iso: string) => { try { localStorage.setItem(GUEST_SEEN, iso) } catch { /* private mode */ } }

export const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka' }).format(new Date(iso))
}

const call = async (url: string, method: string, body?: unknown) => {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error ?? 'That didn’t work.')
  return result
}

// Shared by the bell and the /notifications page. Refreshes every minute and when the tab comes back.
export function useNotifications() {
  const [data, setData] = useState<Data | null>(null)
  const [seen, setSeen] = useState<string | null>(null)
  const load = useCallback(async () => {
    try {
      const d = await call('/api/notifications', 'GET') as Data
      setData(d)
      setSeen(d.signedIn ? d.seenAt : readGuestSeen())
    } catch { setData(d => d ?? { notes: [], seenAt: null, pending: [], signedIn: false, role: null }) }
  }, [])
  useEffect(() => {
    load()
    const timer = setInterval(load, 60_000)
    const focus = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', focus)
    window.addEventListener('notes-changed', load)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', focus); window.removeEventListener('notes-changed', load) }
  }, [load])
  const unread = (data?.notes ?? []).filter(n => !seen || n.createdAt > seen).length + (data?.pending.length ?? 0)
  const markSeen = useCallback(async () => {
    const now = new Date().toISOString()
    setSeen(now)
    if (data?.signedIn) await fetch('/api/notifications/seen', { method: 'POST' }).catch(() => {})
    else writeGuestSeen(now)
  }, [data?.signedIn])
  return { data, seen, unread, load, markSeen }
}

export const isAdminRole = (role?: string | null) => role === 'admin' || role === 'super_admin'

function KindIcon({ note }: { note: Note }) {
  if (note.kind === 'batch_request') return <UserPlus size={16} aria-hidden="true" />
  if (note.kind === 'batch_decision') return note.data.status === 'approved' ? <CheckCircle2 size={16} aria-hidden="true" /> : <XCircle size={16} aria-hidden="true" />
  if (note.kind === 'new') return <Sparkles size={16} aria-hidden="true" />
  return <Megaphone size={16} aria-hidden="true" />
}

const statusLabel: Record<string, string> = { pending: 'Waiting', approved: 'Approved', rejected: 'Turned down', removed: 'Removed' }

// Batch requests still waiting. The super admin approves or turns them down right here.
export function PendingRequests({ pending, role, onDone }: { pending: Pending[]; role: string | null; onDone: () => void }) {
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const decide = async (p: Pending, status: 'approved' | 'rejected') => {
    setBusy(`${status}-${p.userId}`); setError('')
    try { await call('/api/admin/batch', 'PATCH', { userId: p.userId, status }); onDone(); window.dispatchEvent(new Event('notes-changed')) }
    catch (e) { setError(e instanceof Error ? e.message : 'That didn’t work.') }
    finally { setBusy('') }
  }
  if (!pending.length) return null
  return <section className="nb-pending">
    <h4><Layers size={14} aria-hidden="true" /> Batch requests waiting · {pending.length}</h4>
    {error && <p className="nb-error" role="alert">{error}</p>}
    {pending.map(p => <div key={p.userId} className="nb-req">
      <div className="nb-req-text"><strong>{p.name}</strong><span>{p.email}</span><em>{ago(p.requestedAt)}{p.accountName && p.accountName !== p.name ? ` · account: ${p.accountName}` : ''}</em></div>
      {role === 'super_admin'
        ? <div className="nb-req-actions">
          <button className="nb-btn ok" disabled={!!busy} onClick={() => decide(p, 'approved')} title="Approve">{busy === `approved-${p.userId}` ? <Loader2 className="spin" size={14} /> : <Check size={14} />} Approve</button>
          <button className="nb-btn" disabled={!!busy} onClick={() => decide(p, 'rejected')} title="Turn down">{busy === `rejected-${p.userId}` ? <Loader2 className="spin" size={14} /> : <X size={14} />}</button>
        </div>
        : <Link className="nb-btn" href="/admin#batch">Open</Link>}
    </div>)}
  </section>
}

export function NoteList({ notes, seen, role, onDelete, empty = 'No notifications yet.' }: { notes: Note[]; seen: string | null; role: string | null; onDelete?: (n: Note) => void; empty?: string }) {
  if (!notes.length) return <p className="nb-empty">{empty}</p>
  return <ul className="nb-list">
    {notes.map(n => {
      const unread = !seen || n.createdAt > seen
      const status = n.kind === 'batch_request' ? String(n.data.status ?? '') : ''
      const inner = <>
        <span className={`nb-ico k-${n.kind}`}><KindIcon note={n} /></span>
        <span className="nb-text">
          <strong>{n.title}</strong>
          {n.body && <span>{n.body}</span>}
          <em>{ago(n.createdAt)}{n.audience === 'admins' ? ' · admins' : ''}{status && isAdminRole(role) ? <b className={`nb-chip s-${status}`}>{statusLabel[status] ?? status}</b> : null}</em>
        </span>
        {unread && <i className="nb-dot" aria-label="New" />}
      </>
      return <li key={n.id} className={unread ? 'unread' : ''}>
        {n.link ? (n.link.startsWith('/') ? <Link href={n.link} className="nb-item">{inner}</Link> : <a href={n.link} className="nb-item" target="_blank" rel="noopener">{inner}</a>) : <div className="nb-item">{inner}</div>}
        {onDelete && <button className="nb-del" onClick={() => onDelete(n)} aria-label="Remove notification" title="Remove"><Trash2 size={14} /></button>}
      </li>
    })}
  </ul>
}

// The bell in the header.
export default function NotificationBell() {
  const { data, seen, unread, load, markSeen } = useNotifications()
  const [open, setOpen] = useState(false)
  const [shownSeen, setShownSeen] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const path = usePathname()

  useEffect(() => { setOpen(false) }, [path])
  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false) }
    const esc = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  const toggle = () => {
    if (!open) { setShownSeen(seen); markSeen() } // keep the "new" dots while the panel is open
    setOpen(o => !o)
  }
  const notes = (data?.notes ?? []).slice(0, 12)

  return <div className="nb" ref={box}>
    <button className="nb-bell" onClick={toggle} aria-expanded={open} aria-haspopup="dialog" aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}>
      <Bell size={17} aria-hidden="true" />
      {unread > 0 && <span className="nb-badge">{unread > 9 ? '9+' : unread}</span>}
    </button>
    {open && <div className="nb-menu" role="dialog" aria-label="Notifications">
      <header><strong>Notifications</strong><Link href="/notifications">See all</Link></header>
      {data === null ? <p className="nb-empty"><Loader2 className="spin" size={16} aria-hidden="true" /> Loading…</p> : <>
        {isAdminRole(data.role) && <PendingRequests pending={data.pending} role={data.role} onDone={load} />}
        <NoteList notes={notes} seen={shownSeen} role={data.role} />
      </>}
    </div>}
  </div>
}

'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import './notifications.css'
import { Bell } from '@/components/icons/Bell'
import { BookOpen } from '@/components/icons/BookOpen'
import { Check } from '@/components/icons/Check'
import { CheckCheck } from '@/components/icons/CheckCheck'
import { CheckCircle2 } from '@/components/icons/CheckCircle2'
import { Layers } from '@/components/icons/Layers'
import { Loader2 } from 'lucide-react'
import { Megaphone } from '@/components/icons/Megaphone'
import { Package } from '@/components/icons/Package'
import { RefreshCw } from '@/components/icons/RefreshCw'
import { Sparkles } from '@/components/icons/Sparkles'
import { Trash2 } from '@/components/icons/Trash2'
import { UserPlus } from '@/components/icons/UserPlus'
import { X } from '@/components/icons/X'
import { XCircle } from '@/components/icons/XCircle'

export type Category = 'announcement' | 'update' | 'tool' | 'guide' | 'software' | 'account'
export type Note = { id: number; audience: 'all' | 'users' | 'admins' | 'user'; kind: 'announcement' | 'new' | 'batch_request' | 'batch_decision'; category?: Category; title: string; body: string; link: string; createdAt: string; data: Record<string, unknown> }
export type Pending = { userId: number; name: string; email: string; accountName: string; requestedAt: string }
type Data = { notes: Note[]; seenAt: string | null; reads?: number[]; pending: Pending[]; signedIn: boolean; role: string | null }

// Guests keep "mark all read" and the notes they opened in their own browser.
const GUEST_SEEN = 'bappi-notes-seen'
const GUEST_READ = 'bappi-notes-read'
const readGuestSeen = () => { try { return localStorage.getItem(GUEST_SEEN) } catch { return null } }
const writeGuestSeen = (iso: string) => { try { localStorage.setItem(GUEST_SEEN, iso) } catch { /* private mode */ } }
const readGuestReads = (): number[] => { try { const v = JSON.parse(localStorage.getItem(GUEST_READ) ?? '[]'); return Array.isArray(v) ? v.filter(Number.isInteger) : [] } catch { return [] } }
const writeGuestReads = (ids: number[]) => { try { localStorage.setItem(GUEST_READ, JSON.stringify(ids.slice(-300))) } catch { /* private mode */ } }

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

export const categoryOf = (n: Note): Category => n.category ?? (n.kind === 'batch_request' || n.kind === 'batch_decision' ? 'account' : n.kind === 'new' ? (n.link.startsWith('/software-library') ? 'software' : 'update') : 'announcement')
export const CATEGORY_LABEL: Record<Category, string> = { announcement: 'Announcement', update: 'Update', tool: 'New tool', guide: 'Guide', software: 'Software', account: 'Account' }
export type Filter = 'all' | 'updates' | 'announcements'
export const FILTERS: [Filter, string][] = [['all', 'All'], ['updates', 'Updates'], ['announcements', 'Announcements']]
export const inFilter = (n: Note, f: Filter) => f === 'all' || (f === 'announcements' ? categoryOf(n) === 'announcement' : ['update', 'tool', 'guide', 'software'].includes(categoryOf(n)))

// ---------- One shared store for the bell and the /notifications page ----------
// Polls every 10 seconds while the tab is visible (paused while it is hidden), and refreshes when the tab
// comes back or something on the page changes notifications. A note that arrives while the visitor is on
// the site (after the first load) becomes the "fresh" one, which the bell shows as a toast.
type State = { data: Data | null; seen: string | null; reads: number[]; fresh: Note | null }
let state: State = { data: null, seen: null, reads: [], fresh: null }
const subs = new Set<() => void>()
const set = (next: Partial<State>) => { state = { ...state, ...next }; subs.forEach(f => f()) }
let started = false
let known: Set<number> | null = null
let loading = false

const isUnread = (n: Note, seen: string | null, reads: number[]) => (!seen || n.createdAt > seen) && !reads.includes(n.id)

async function load() {
  if (loading) return
  loading = true
  try {
    const d = await call('/api/notifications', 'GET') as Data
    const seen = d.signedIn ? d.seenAt : readGuestSeen()
    const reads = d.signedIn ? [...new Set([...(d.reads ?? []), ...state.reads.filter(id => d.notes.some(n => n.id === id))])] : readGuestReads()
    let fresh = state.fresh
    if (known) {
      const arrived = d.notes.filter(n => !known!.has(n.id) && isUnread(n, seen, reads))
      if (arrived.length) fresh = arrived[0]
    }
    known = new Set(d.notes.map(n => n.id))
    set({ data: d, seen, reads, fresh })
  } catch {
    if (!state.data) set({ data: { notes: [], seenAt: null, reads: [], pending: [], signedIn: false, role: null } })
  } finally { loading = false }
}

function start() {
  if (started || typeof window === 'undefined') return
  started = true
  load()
  setInterval(() => { if (document.visibilityState === 'visible') load() }, 30_000)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load() })
  window.addEventListener('notes-changed', () => { load() })
}

const subscribe = (f: () => void) => { subs.add(f); start(); return () => { subs.delete(f) } }
const snapshot = () => state
const serverSnapshot = () => state

export function useNotifications() {
  const s = useSyncExternalStore(subscribe, snapshot, serverSnapshot)
  const notes = s.data?.notes ?? []
  const unread = notes.filter(n => isUnread(n, s.seen, s.reads)).length + (s.data?.pending.length ?? 0)
  const markAllRead = useCallback(async () => {
    const now = new Date().toISOString()
    set({ seen: now, fresh: null })
    if (state.data?.signedIn) await fetch('/api/notifications/seen', { method: 'POST' }).catch(() => {})
    else writeGuestSeen(now)
  }, [])
  const markRead = useCallback(async (n: Note) => {
    if (state.reads.includes(n.id)) return
    const reads = [...state.reads, n.id]
    set({ reads, fresh: state.fresh?.id === n.id ? null : state.fresh })
    if (state.data?.signedIn) await call('/api/notifications/read', 'POST', { id: n.id }).catch(() => {})
    else writeGuestReads(reads)
  }, [])
  const dismissFresh = useCallback(() => set({ fresh: null }), [])
  return { data: s.data, seen: s.seen, reads: s.reads, fresh: s.fresh, unread, load, markAllRead, markRead, dismissFresh, isUnread: (n: Note) => isUnread(n, s.seen, s.reads) }
}

export const isAdminRole = (role?: string | null) => role === 'admin' || role === 'super_admin'

export function KindIcon({ note, size = 16 }: { note: Note; size?: number }) {
  if (note.kind === 'batch_request') return <UserPlus size={size} aria-hidden="true" />
  if (note.kind === 'batch_decision') return note.data.status === 'approved' ? <CheckCircle2 size={size} aria-hidden="true" /> : <XCircle size={size} aria-hidden="true" />
  const c = categoryOf(note)
  if (c === 'update') return <RefreshCw size={size} aria-hidden="true" />
  if (c === 'tool') return <Sparkles size={size} aria-hidden="true" />
  if (c === 'guide') return <BookOpen size={size} aria-hidden="true" />
  if (c === 'software') return <Package size={size} aria-hidden="true" />
  return <Megaphone size={size} aria-hidden="true" />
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

// Filter tabs with a count of unread notes in each.
export function FilterTabs({ value, onChange, notes, unreadOf }: { value: Filter; onChange: (f: Filter) => void; notes: Note[]; unreadOf: (n: Note) => boolean }) {
  return <div className="nb-tabs" role="tablist" aria-label="Filter notifications">
    {FILTERS.map(([f, label]) => {
      const n = notes.filter(x => inFilter(x, f) && unreadOf(x)).length
      return <button key={f} role="tab" aria-selected={value === f} className={value === f ? 'on' : ''} onClick={() => onChange(f)}>{label}{n > 0 && <b>{n}</b>}</button>
    })}
  </div>
}

export function NoteList({ notes, unreadOf, role, onOpen, onDelete, empty = 'No notifications yet.' }: { notes: Note[]; unreadOf: (n: Note) => boolean; role: string | null; onOpen?: (n: Note) => void; onDelete?: (n: Note) => void; empty?: string }) {
  if (!notes.length) return <p className="nb-empty">{empty}</p>
  return <ul className="nb-list">
    {notes.map(n => {
      const unread = unreadOf(n)
      const status = n.kind === 'batch_request' ? String(n.data.status ?? '') : ''
      const cat = categoryOf(n)
      const inner = <>
        <span className={`nb-ico c-${cat} k-${n.kind}`}><KindIcon note={n} /></span>
        <span className="nb-text">
          <strong>{n.title}</strong>
          {n.body && <span>{n.body}</span>}
          <em><b className={`nb-cat c-${cat}`}>{CATEGORY_LABEL[cat]}</b>{ago(n.createdAt)}{n.audience === 'admins' ? ' · admins' : ''}{status && isAdminRole(role) ? <b className={`nb-chip s-${status}`}>{statusLabel[status] ?? status}</b> : null}</em>
        </span>
        {unread && <i className="nb-dot" aria-label="Unread" />}
      </>
      const open = () => onOpen?.(n)
      return <li key={n.id} className={unread ? 'unread' : ''}>
        {n.link
          ? (n.link.startsWith('/') ? <Link href={n.link} className="nb-item" onClick={open}>{inner}</Link> : <a href={n.link} className="nb-item" target="_blank" rel="noopener" onClick={open}>{inner}</a>)
          : <button type="button" className="nb-item" onClick={open}>{inner}</button>}
        {onDelete && <button className="nb-del" onClick={() => onDelete(n)} aria-label="Remove notification" title="Remove"><Trash2 size={14} /></button>}
      </li>
    })}
  </ul>
}

// A small card in the corner when a notification arrives while the visitor is on the site.
function Toast({ note, onOpen, onClose }: { note: Note; onOpen: () => void; onClose: () => void }) {
  useEffect(() => { const t = setTimeout(onClose, 6000); return () => clearTimeout(t) }, [note.id, onClose])
  const cat = categoryOf(note)
  return <div className="nb-toast" role="status" aria-live="polite">
    <button type="button" className="nb-toast-main" onClick={onOpen}>
      <span className={`nb-ico c-${cat} k-${note.kind}`}><KindIcon note={note} /></span>
      <span className="nb-text"><em><b className={`nb-cat c-${cat}`}>{CATEGORY_LABEL[cat]}</b>just now</em><strong>{note.title}</strong>{note.body && <span>{note.body}</span>}</span>
    </button>
    <button type="button" className="nb-toast-x" onClick={onClose} aria-label="Close"><X size={14} /></button>
    <i className="nb-toast-bar" aria-hidden="true" />
  </div>
}

// The bell in the header.
export default function NotificationBell() {
  const { data, unread, fresh, load, markAllRead, markRead, dismissFresh, isUnread } = useNotifications()
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const box = useRef<HTMLDivElement>(null)
  const path = usePathname()
  const router = useRouter()

  useEffect(() => { setOpen(false) }, [path])
  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false) }
    const esc = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  const all = data?.notes ?? []
  const notes = all.filter(n => inFilter(n, filter)).slice(0, 15)
  const openToast = () => {
    if (!fresh) return
    markRead(fresh)
    if (fresh.link) { if (fresh.link.startsWith('/')) router.push(fresh.link); else window.open(fresh.link, '_blank', 'noopener') }
    else setOpen(true)
    dismissFresh()
  }

  return <div className="nb" ref={box}>
    <button className={`nb-bell${unread > 0 ? ' has' : ''}`} onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="dialog" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
      <Bell size={17} aria-hidden="true" />
      {unread > 0 && <span className="nb-badge">{unread > 9 ? '9+' : unread}</span>}
    </button>
    {open && <div className="nb-menu" role="dialog" aria-label="Notifications">
      <header>
        <strong>Notifications</strong>
        <div className="nb-head-actions">
          {unread > 0 && <button type="button" className="nb-link" onClick={markAllRead}><CheckCheck size={14} aria-hidden="true" /> Mark all read</button>}
          <Link href="/notifications" className="nb-link">See all</Link>
        </div>
      </header>
      {data === null ? <p className="nb-empty"><Loader2 className="spin" size={16} aria-hidden="true" /> Loading…</p> : <>
        <FilterTabs value={filter} onChange={setFilter} notes={all} unreadOf={isUnread} />
        {isAdminRole(data.role) && filter === 'all' && <PendingRequests pending={data.pending} role={data.role} onDone={load} />}
        <NoteList notes={notes} unreadOf={isUnread} role={data.role} onOpen={n => { markRead(n); if (n.link) setOpen(false) }} empty={filter === 'all' ? 'No notifications yet.' : 'Nothing here yet.'} />
      </>}
    </div>}
    {fresh && !open && <Toast note={fresh} onOpen={openToast} onClose={dismissFresh} />}
  </div>
}

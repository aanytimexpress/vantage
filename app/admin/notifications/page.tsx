'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { CalendarClock } from '@/components/icons/CalendarClock'
import { Eye } from '@/components/icons/Eye'
import { Loader2 } from 'lucide-react'
import { Megaphone } from '@/components/icons/Megaphone'
import { Send } from '@/components/icons/Send'
import { Trash2 } from '@/components/icons/Trash2'
import { Users } from '@/components/icons/Users'
import { CATEGORY_LABEL, NoteList, ago, categoryOf, type Category, type Note } from '@/components/Notifications'
import '@/components/notifications.css'

type Audience = 'all' | 'users' | 'admins' | 'user'
type Sent = Note & { scheduled: boolean; target: { email: string; name: string } | null; author: string | null }
type Account = { id: number; email: string; name: string }

const AUDIENCE_LABEL: Record<Audience, string> = { all: 'Everyone (guests too)', users: 'Signed-in users', admins: 'Admins only', user: 'One person' }
const SEND_CATEGORIES: Category[] = ['announcement', 'update', 'tool', 'guide', 'software']
const dhaka = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Dhaka' }).format(new Date(iso))
// A datetime-local value is read as Bangladesh time (UTC+6, no daylight saving).
const fromDhakaLocal = (value: string) => value ? new Date(`${value}:00+06:00`).toISOString() : ''

// Admin → Notifications: write one with a live preview, choose who gets it and when, and manage what was sent.
export default function AdminNotificationsPage() {
  const [role, setRole] = useState<string | null | undefined>(undefined)
  const [sent, setSent] = useState<Sent[] | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [link, setLink] = useState('')
  const [category, setCategory] = useState<Category>('announcement')
  const [audience, setAudience] = useState<Audience>('all')
  const [email, setEmail] = useState('')
  const [when, setWhen] = useState('')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = () => fetch('/api/admin/notifications').then(r => r.json()).then(d => setSent(d.notes ?? [])).catch(() => setSent([]))
  useEffect(() => {
    fetch('/api/auth/me').then(r => r.json()).then(d => {
      const r = d.user?.role ?? null
      setRole(r)
      if (r && r !== 'user') {
        load()
        fetch('/api/admin/users').then(x => x.json()).then(u => setAccounts((u.users ?? []).map((a: Account) => ({ id: a.id, email: a.email, name: a.name })))).catch(() => {})
      }
    }).catch(() => setRole(null))
  }, [])

  const preview: Note = useMemo(() => ({
    id: -1, audience: audience === 'user' ? 'user' : audience, kind: 'announcement', category, title: title.trim() || 'Your title shows here',
    body: body.trim(), link: '', createdAt: new Date().toISOString(), data: {},
  }), [title, body, link, category, audience])

  const send = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy('send'); setMsg(null)
    try {
      const r = await fetch('/api/admin/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, body, link, category, audience, email, publishAt: fromDhakaLocal(when) }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error ?? 'That didn’t work.')
      const later = when && new Date(fromDhakaLocal(when)).getTime() > Date.now() + 30_000
      setTitle(''); setBody(''); setLink(''); setWhen('')
      setMsg({ ok: true, text: later ? `Scheduled for ${dhaka(fromDhakaLocal(when))} (Bangladesh time).` : `Sent to ${AUDIENCE_LABEL[audience].toLowerCase()}. It shows in the bell within about 10 seconds.` })
      load(); window.dispatchEvent(new Event('notes-changed'))
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'That didn’t work.' }) }
    finally { setBusy('') }
  }
  const remove = async (n: Sent) => {
    if (!confirm(`Remove “${n.title}”? It disappears from everyone’s bell.`)) return
    setBusy(`del-${n.id}`)
    await fetch(`/api/admin/notifications?id=${n.id}`, { method: 'DELETE' }).catch(() => {})
    setBusy(''); load(); window.dispatchEvent(new Event('notes-changed'))
  }

  if (role === undefined) return <main className="home"><div className="home-wrap"><p className="admin-empty"><Loader2 className="spin" size={18} /> Loading…</p></div></main>
  if (!role || role === 'user') return <main className="home"><div className="home-wrap"><div className="admin-gate"><h1>Admins only</h1><p>Sign in with an admin account.</p><Link className="btn primary" href="/login?next=/admin/notifications">Sign in</Link></div></div></main>

  return <main className="home">
    <div className="home-wrap nb-admin">
      <section className="head"><div><h1><Megaphone size={24} aria-hidden="true" /> Notifications</h1><p>Send news to everyone, signed-in users, admins or one person, now or at a set time. New guides, tools and software are announced automatically.</p></div></section>

      <div className="nb-admin-grid">
        <form className="nb-panel nb-compose" onSubmit={send}>
          <h2><Send size={17} aria-hidden="true" /> New notification</h2>
          <label className="field"><span>Title</span><input value={title} onChange={e => setTitle(e.target.value)} required minLength={2} maxLength={160} placeholder="New tool: Image Resizer is live" /></label>
          <label className="field"><span>Text (optional)</span><textarea value={body} onChange={e => setBody(e.target.value)} maxLength={1000} rows={3} placeholder="One or two sentences about what is new." /></label>
          <label className="field"><span>Link (optional)</span><input value={link} onChange={e => setLink(e.target.value)} maxLength={400} placeholder="/tools/image-resizer or https://…" /></label>
          <div className="nb-compose-row">
            <label className="field"><span>Type</span><select value={category} onChange={e => setCategory(e.target.value as Category)}>{SEND_CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select></label>
            <label className="field"><span>Who gets it</span><select value={audience} onChange={e => setAudience(e.target.value as Audience)}>{(Object.keys(AUDIENCE_LABEL) as Audience[]).map(a => <option key={a} value={a}>{AUDIENCE_LABEL[a]}</option>)}</select></label>
          </div>
          {audience === 'user' && <label className="field"><span>Person (email)</span>
            <input list="nb-accounts" value={email} onChange={e => setEmail(e.target.value)} required placeholder="name@gmail.com" />
            <datalist id="nb-accounts">{accounts.map(a => <option key={a.id} value={a.email}>{a.name}</option>)}</datalist>
          </label>}
          <label className="field"><span>Send at (Bangladesh time, optional)</span><input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} /></label>
          {msg && <p className={msg.ok ? 'nb-ok' : 'nb-error'} role="status">{msg.text}</p>}
          <button className="btn primary" disabled={!!busy}>{busy === 'send' ? <Loader2 className="spin" size={15} /> : when ? <CalendarClock size={15} /> : <Send size={15} />} {when ? 'Schedule' : 'Send now'}</button>
        </form>

        <aside className="nb-panel nb-preview">
          <h2><Eye size={17} aria-hidden="true" /> Preview in the bell</h2>
          <div className="nb-preview-menu"><NoteList notes={[preview]} unreadOf={() => true} role={null} /></div>
          <p className="nb-preview-note"><Users size={14} aria-hidden="true" /> {AUDIENCE_LABEL[audience]}{audience === 'user' && email ? `: ${email}` : ''}{when ? ` · ${dhaka(fromDhakaLocal(when))}` : ' · right away'}</p>
        </aside>
      </div>

      <section className="nb-panel nb-sent">
        <h2>Sent and scheduled</h2>
        {sent === null ? <p className="nb-empty"><Loader2 className="spin" size={16} /> Loading…</p> : !sent.length ? <p className="nb-empty">Nothing sent yet.</p> :
          <div className="admin-table-wrap"><table className="admin-table">
            <thead><tr><th>Notification</th><th>Type</th><th>Who</th><th>When</th><th><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>{sent.map(n => {
              const cat = categoryOf(n)
              return <tr key={n.id}>
                <td><strong>{n.title}</strong>{n.body && <div className="nb-sent-body">{n.body}</div>}{n.author && <div className="nb-sent-body">by {n.author}</div>}</td>
                <td><b className={`nb-cat c-${cat}`}>{CATEGORY_LABEL[cat]}</b></td>
                <td>{n.audience === 'user' ? (n.target ? `${n.target.name || n.target.email}` : 'One person') : AUDIENCE_LABEL[n.audience]}</td>
                <td>{n.scheduled ? <span className="nb-chip s-pending">Scheduled · {dhaka(n.createdAt)}</span> : <span title={dhaka(n.createdAt)}>{ago(n.createdAt)}</span>}</td>
                <td><button className="nb-btn" disabled={busy === `del-${n.id}`} onClick={() => remove(n)} aria-label={`Remove ${n.title}`}>{busy === `del-${n.id}` ? <Loader2 className="spin" size={14} /> : <Trash2 size={14} />}</button></td>
              </tr>
            })}</tbody>
          </table></div>}
      </section>
    </div>
  </main>
}

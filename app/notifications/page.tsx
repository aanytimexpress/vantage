'use client'

import { useEffect, useState } from 'react'
import { Bell, Loader2, Megaphone, Send } from 'lucide-react'
import { NoteList, PendingRequests, isAdminRole, useNotifications, type Note } from '@/components/Notifications'

// Every notification this visitor can see. The super admin can also post one for everyone (or for
// admins only) and remove old ones; admins answer Batch requests at the top.
export default function NotificationsPage() {
  const { data, seen, load, markSeen } = useNotifications()
  const [shownSeen, setShownSeen] = useState<string | null | undefined>(undefined)
  // Keep the "new" dots for this visit, then count everything as seen.
  useEffect(() => { if (data && shownSeen === undefined) { setShownSeen(seen); markSeen() } }, [data, seen, shownSeen, markSeen])
  const isSuper = data?.role === 'super_admin'

  const remove = async (n: Note) => {
    if (!confirm(`Remove “${n.title}”?`)) return
    await fetch(`/api/notifications?id=${n.id}`, { method: 'DELETE' })
    load()
  }

  return <main className="nb-page">
    <section className="head"><div><h1><Bell size={24} aria-hidden="true" /> Notifications</h1><p>New things on the site{isAdminRole(data?.role) ? ', Batch requests and admin updates' : ''}.</p></div></section>
    {data === null ? <p className="nb-empty"><Loader2 className="spin" size={16} aria-hidden="true" /> Loading…</p> : <>
      {isSuper && <Compose onPosted={load} />}
      {isAdminRole(data.role) && <div className="nb-panel"><PendingRequests pending={data.pending} role={data.role} onDone={load} /></div>}
      <div className="nb-panel"><NoteList notes={data.notes} seen={shownSeen ?? null} role={data.role} onDelete={isSuper ? remove : undefined} /></div>
    </>}
  </main>
}

function Compose({ onPosted }: { onPosted: () => void }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [link, setLink] = useState('')
  const [audience, setAudience] = useState<'all' | 'admins'>('all')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const post = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setMsg(null)
    try {
      const r = await fetch('/api/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, body, link, audience }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error ?? 'That didn’t work.')
      setTitle(''); setBody(''); setLink(''); setMsg({ ok: true, text: 'Posted. Everyone sees it in the bell.' }); onPosted()
      window.dispatchEvent(new Event('notes-changed'))
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'That didn’t work.' }) }
    finally { setBusy(false) }
  }
  return <form className="nb-panel nb-compose" onSubmit={post}>
    <h2><Megaphone size={17} aria-hidden="true" /> Post a notification</h2>
    <label className="field"><span>Title</span><input value={title} onChange={e => setTitle(e.target.value)} required minLength={2} maxLength={160} placeholder="New tool: Batch is live" /></label>
    <label className="field"><span>Text (optional)</span><textarea value={body} onChange={e => setBody(e.target.value)} maxLength={1000} rows={2} /></label>
    <div className="nb-compose-row">
      <label className="field"><span>Link (optional)</span><input value={link} onChange={e => setLink(e.target.value)} maxLength={400} placeholder="/batch" /></label>
      <label className="field"><span>Who sees it</span><select value={audience} onChange={e => setAudience(e.target.value as 'all' | 'admins')}><option value="all">Everyone</option><option value="admins">Admins only</option></select></label>
    </div>
    {msg && <p className={msg.ok ? 'nb-ok' : 'nb-error'} role="status">{msg.text}</p>}
    <button className="btn primary" disabled={busy}>{busy ? <Loader2 className="spin" size={15} /> : <Send size={15} />} Post</button>
  </form>
}

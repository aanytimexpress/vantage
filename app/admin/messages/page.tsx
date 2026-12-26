'use client'

import { useCallback, useEffect, useState } from 'react'
import { Ban } from '@/components/icons/Ban'
import { Flag } from '@/components/icons/Flag'
import { HardDrive } from '@/components/icons/HardDrive'
import { Loader2 } from 'lucide-react'
import { Lock } from '@/components/icons/Lock'
import { MessageCircle } from '@/components/icons/MessageCircle'
import { Users } from '@/components/icons/Users'
import '@/app/messages/messages.css'

type Report = { id: number; reporter: { id: number; name: string }; reported: { id: number; name: string } | null; reason: string; shared: { id: number; sender: string; at: string; text: string }[]; status: string; at: string }
type Overview = { users: number; direct: number; groups: number; messages: number; messagesToday: number; files: number; bytes: number; reports: Report[]; bans: { id: number; name: string; reason: string; at: string }[] }
const size = (n: number) => n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`
const when = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Dhaka' }).format(new Date(iso))

// Admin → Messages. Chats are end-to-end encrypted, so this page has counts, storage, reports (only what the reporter
// chose to share) and a switch to turn Messages off for an account. No message, file or group name is shown here.
export default function AdminMessagesPage() {
  const [data, setData] = useState<Overview | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => fetch('/api/admin/messages', { cache: 'no-store' }).then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error ?? 'Could not load.'); setData(d) }).catch(e => setErr(e.message)), [])
  useEffect(() => { void load() }, [load])
  const act = async (body: Record<string, unknown>) => {
    setBusy(true)
    const r = await fetch('/api/admin/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (!r.ok) setErr((await r.json().catch(() => ({}))).error ?? 'That did not work.')
    await load(); setBusy(false)
  }
  if (err && !data) return <div className="admin-page"><p className="mx-err">{err}</p></div>
  if (!data) return <div className="admin-page"><Loader2 className="spin" size={22} /></div>
  const stat = (icon: React.ReactNode, label: string, value: string) => <div className="mx-code"><p style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{icon} {label}</p><code>{value}</code></div>
  return <div className="admin-page" style={{ display: 'grid', gap: 16, padding: 20 }}>
    <h1 style={{ margin: 0 }}>ALPHA 12</h1>
    <p className="mx-hint"><Lock size={12} /> Chats are end-to-end encrypted. Nobody here, the super admin included, can read messages, files or group names. Problems come in only through reports, with what the reporter chose to share.</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10 }}>
      {stat(<Users size={14} />, 'People using ALPHA 12', String(data.users))}
      {stat(<MessageCircle size={14} />, 'Chats (direct / groups)', `${data.direct} / ${data.groups}`)}
      {stat(<MessageCircle size={14} />, 'Messages (last 24 h)', `${data.messages} (${data.messagesToday})`)}
      {stat(<HardDrive size={14} />, 'Encrypted files', `${data.files} · ${size(data.bytes)}`)}
    </div>
    <Announce />
    <h2 style={{ margin: '8px 0 0', fontSize: 17 }}><Flag size={16} /> Reports</h2>
    {!data.reports.length && <p className="mx-hint">No reports.</p>}
    {data.reports.map(r => <div key={r.id} className="mx-code" style={{ opacity: r.status === 'open' ? 1 : .6 }}>
      <p><strong>{r.reporter.name}</strong> reported {r.reported ? <strong>{r.reported.name}</strong> : 'a group'} · {when(r.at)} · {r.status}</p>
      <p style={{ color: 'var(--text)' }}>{r.reason}</p>
      {r.shared.map(s => <p key={s.id} className="mx-hint">“{s.text}” from {s.sender}, {when(s.at)}</p>)}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn ghost sm" disabled={busy} onClick={() => act({ action: r.status === 'open' ? 'resolve' : 'reopen', reportId: r.id })}>{r.status === 'open' ? 'Mark handled' : 'Reopen'}</button>
        {r.reported && !data.bans.some(b => b.id === r.reported!.id) && <button className="btn ghost sm mx-danger" disabled={busy} onClick={() => { if (confirm(`Turn off ALPHA 12 for ${r.reported!.name}?`)) void act({ action: 'ban', userId: r.reported!.id, reason: `Report #${r.id}` }) }}><Ban size={14} /> Turn off ALPHA 12 for {r.reported.name}</button>}
      </div>
    </div>)}
    <h2 style={{ margin: '8px 0 0', fontSize: 17 }}><Ban size={16} /> ALPHA 12 turned off</h2>
    {!data.bans.length && <p className="mx-hint">Nobody.</p>}
    {data.bans.map(b => <div key={b.id} className="mx-person"><span>{b.name} · {b.reason || 'no reason'} · {when(b.at)}</span><button className="btn ghost sm" disabled={busy} onClick={() => act({ action: 'unban', userId: b.id })}>Turn back on</button></div>)}
    {err && <p className="mx-err">{err}</p>}
  </div>
}

type AnnounceStatus = { live: boolean; remaining: number; sent: number; failed: number; optedOut: number; preview?: string }
// The Messages announcement email (same Bangla notice as the site popup). Sends in small batches until everyone has it.
function Announce() {
  const [st, setSt] = useState<AnnounceStatus | null>(null)
  const [sending, setSending] = useState(false), [err, setErr] = useState(''), [test, setTest] = useState('')
  const call = async (action: string) => {
    const r = await fetch('/api/admin/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error ?? 'That did not work.')
    return d as AnnounceStatus
  }
  useEffect(() => { call('announce-status').then(setSt).catch(e => setErr(e.message)) }, [])
  const send = async () => {
    if (!st || !confirm(`Send the ALPHA 12 announcement email to ${st.remaining} people? This can't be taken back.`)) return
    setSending(true); setErr('')
    try { let s = st; while (s.remaining > 0) { s = await call('announce-send'); setSt(x => ({ ...s, preview: x?.preview })) } } catch (e) { setErr(e instanceof Error ? e.message : 'Stopped.') }
    setSending(false)
  }
  if (!st) return err ? <p className="mx-err">{err}</p> : null
  return <div className="mx-code">
    <p><strong style={{ color: 'var(--head)' }}>Announcement email</strong> · sent {st.sent}{st.failed ? `, failed ${st.failed}` : ''} · waiting {st.remaining} · opted out {st.optedOut}</p>
    {!st.live && <p className="mx-hint">Sending is off until the owner has checked everything and says to send.</p>}
    {st.preview && <iframe title="Email preview" sandbox="" srcDoc={st.preview} style={{ width: '100%', height: 520, border: 0, borderRadius: 10, background: '#fff' }} />}
    <button className="btn ghost" disabled={sending} onClick={async () => { setErr(''); setTest('Sending…'); try { const r = await call('announce-test') as unknown as { to: string }; setTest(`Test sent to ${r.to}`) } catch (e) { setTest(''); setErr(e instanceof Error ? e.message : 'Not sent.') } }}>Send a test to me</button>
    {test && <p className="mx-hint">{test}</p>}
    <button className="btn primary" disabled={!st.live || sending || st.remaining === 0} onClick={send}>{sending ? <><Loader2 className="spin" size={16} /> Sending… {st.sent} sent</> : `Send to ${st.remaining} people`}</button>
    {err && <p className="mx-err">{err}</p>}
  </div>
}

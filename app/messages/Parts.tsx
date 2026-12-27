'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Download } from '@/components/icons/Download'
import { Check, FileFill, LinkIcon, MicFill, PauseFill, PlayFill, Search, Send, X } from '@/components/icons/chat'
import { api, isPreviewImage, type Conv, type Engine, type FileInfo, type GroupMeta, type Member } from '@/lib/messages/client'
import { LINK, type MediaItem } from '@/lib/messages/log'
import { clock } from './Call'
import { Avatar, Modal, full, sizeText, time } from './ui'

// ---------- opened files ----------
// Decrypted pictures and voice messages stay in memory for a while, so going back to a chat shows them at once.
const kept = new Map<string, { url: Promise<string>; size: number }>()
export function fileUrl(engine: Engine, file: FileInfo) {
  const hit = kept.get(file.id)
  if (hit) { kept.delete(file.id); kept.set(file.id, hit); return hit.url }
  const url = engine.downloadFile(file).then(b => URL.createObjectURL(b))
  url.catch(() => kept.delete(file.id))
  kept.set(file.id, { url, size: file.size })
  let total = 0
  for (const v of kept.values()) total += v.size
  for (const [id, v] of kept) { if (total < 200 * 1048576 || id === file.id) break; kept.delete(id); total -= v.size; void v.url.then(u => URL.revokeObjectURL(u)).catch(() => {}) }
  return url
}
export async function saveFile(engine: Engine, file: FileInfo, onProgress?: (pct: number) => void) {
  const href = URL.createObjectURL(await engine.downloadFile(file, onProgress))
  const a = document.createElement('a'); a.href = href; a.download = file.name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 30_000)
}
export const isPicture = (f: FileInfo) => isPreviewImage(f.type) && f.size <= 12 * 1024 * 1024

// ---------- text with links and mentions ----------
export function RichText({ body, mentions, members }: { body: string; mentions?: number[]; members: Member[] }) {
  const names = (mentions ?? []).map(id => members.find(m => m.id === id)?.name).filter((n): n is string => !!n).sort((a, b) => b.length - a.length)
  const parts: React.ReactNode[] = []
  const withNames = (t: string, key: string) => {
    if (!names.length) { parts.push(t); return }
    const re = new RegExp(`@(${names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g')
    let at = 0
    for (const m of t.matchAll(re)) { parts.push(t.slice(at, m.index)); parts.push(<b key={`${key}${m.index}`} className="mx-at">{m[0]}</b>); at = m.index + m[0].length }
    parts.push(t.slice(at))
  }
  let at = 0
  for (const m of body.matchAll(LINK)) {
    withNames(body.slice(at, m.index), `t${at}-`)
    parts.push(<a key={`l${m.index}`} href={m[0]} target="_blank" rel="noopener noreferrer">{m[0]}</a>)
    at = m.index + m[0].length
  }
  withNames(body.slice(at), `t${at}-`)
  return <span className="mx-text">{parts}</span>
}

// ---------- voice messages ----------
export function VoiceRecorder({ onDone, onCancel, onError }: { onDone: (file: File, secs: number, wave: number[]) => void; onCancel: () => void; onError: (text: string) => void }) {
  const [secs, setSecs] = useState(0), [level, setLevel] = useState<number[]>([])
  const rec = useRef<MediaRecorder | null>(null), send = useRef(false), props = useRef({ onDone, onCancel, onError })
  props.current = { onDone, onCancel, onError }
  useEffect(() => {
    let off = false, stream: MediaStream | null = null, ctx: AudioContext | null = null, timer = 0
    const levels: number[] = [], parts: Blob[] = []
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
        if (off) { stream.getTracks().forEach(t => t.stop()); return }
        const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t))
        const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32_000 })
        rec.current = r
        ctx = new AudioContext(); const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an)
        const buf = new Uint8Array(an.fftSize), started = Date.now()
        timer = window.setInterval(() => {
          an.getByteTimeDomainData(buf)
          let top = 0; for (const v of buf) top = Math.max(top, Math.abs(v - 128))
          levels.push(Math.min(100, Math.round(top / 1.28))); setLevel(levels.slice(-28))
          const s = (Date.now() - started) / 1000; setSecs(s)
          if (s >= 600 && r.state === 'recording') { send.current = true; r.stop() }
        }, 100)
        r.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
        r.onstop = () => {
          clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); void ctx?.close().catch(() => {})
          if (off || !send.current) return
          const secs = (Date.now() - started) / 1000, kind = (r.mimeType || 'audio/webm').split(';')[0]
          if (secs < 0.7 || !parts.length) { props.current.onCancel(); return }
          const n = 36, wave = Array.from({ length: n }, (_, i) => Math.max(0, ...levels.slice(Math.floor(i * levels.length / n), Math.max(Math.floor(i * levels.length / n) + 1, Math.floor((i + 1) * levels.length / n)))))
          props.current.onDone(new File(parts, `Voice message.${kind.includes('mp4') ? 'm4a' : kind.includes('ogg') ? 'ogg' : 'webm'}`, { type: kind }), Math.round(secs), wave)
        }
        r.start(1000)
      } catch (e) {
        const name = e instanceof DOMException ? e.name : ''
        props.current.onError(name === 'NotAllowedError' ? 'The microphone is blocked. Click the icon next to the site address and allow it.' : name === 'NotFoundError' ? 'No microphone was found on this device.' : 'Recording did not start. Try again.')
      }
    })()
    return () => { off = true; clearInterval(timer); if (rec.current?.state === 'recording') rec.current.stop(); stream?.getTracks().forEach(t => t.stop()) }
  }, [])
  return <div className="mx-rec">
    <button className="mx-icon" onClick={onCancel} title="Cancel" aria-label="Cancel recording"><X size={20} /></button>
    <span className="mx-rec-body"><i className="mx-rec-dot" /><span className="mx-rec-time">{clock(secs)}</span><span className="mx-wave" aria-hidden="true">{level.map((l, i) => <i key={i} style={{ height: `${Math.max(10, l)}%` }} />)}</span></span>
    <button className="mx-send" onClick={() => { send.current = true; if (rec.current?.state === 'recording') rec.current.stop() }} aria-label="Send voice message"><Send size={18} /></button>
  </div>
}
let playing: HTMLAudioElement | null = null
export function VoiceBubble({ engine, file }: { engine: Engine; file: FileInfo }) {
  const [on, setOn] = useState(false), [at, setAt] = useState(0), [busy, setBusy] = useState(false), [err, setErr] = useState(false)
  const el = useRef<HTMLAudioElement | null>(null)
  const secs = file.voice?.secs || 1, wave = file.voice?.wave ?? []
  useEffect(() => () => { el.current?.pause() }, [])
  const toggle = async () => {
    if (on) { el.current?.pause(); return }
    try {
      if (!el.current) {
        setBusy(true)
        const a = new Audio(await fileUrl(engine, file))
        a.onplay = () => { if (playing && playing !== a) playing.pause(); playing = a; setOn(true) }
        a.onpause = () => setOn(false); a.ontimeupdate = () => setAt(a.currentTime); a.onended = () => { setOn(false); setAt(0); a.currentTime = 0 }
        el.current = a
      }
      await el.current.play(); setErr(false)
    } catch { setErr(true) }
    setBusy(false)
  }
  const seek = (e: React.MouseEvent<HTMLElement>) => { if (!el.current) return; const b = e.currentTarget.getBoundingClientRect(); const t = (e.clientX - b.left) / b.width * secs; el.current.currentTime = t; setAt(t) }
  return <div className="mx-voice">
    <button onClick={() => void toggle()} aria-label={on ? 'Pause' : 'Play voice message'}>{busy ? <Loader2 className="spin" size={18} /> : on ? <PauseFill size={18} /> : <PlayFill size={18} />}</button>
    <span className="mx-wave" onClick={seek}>{wave.map((l, i) => <i key={i} className={at > 0 && i / wave.length <= at / secs ? 'on' : ''} style={{ height: `${Math.max(12, l)}%` }} />)}</span>
    <em>{err ? 'Can’t play' : clock(at > 0 ? at : secs)}</em>
  </div>
}

// ---------- forward ----------
export function ForwardDialog({ convs, titleOf, metas, me, onClose, onSend }: { convs: Conv[]; titleOf: (c: Conv) => string; metas: Record<string, GroupMeta | null>; me: number; onClose: () => void; onSend: (c: Conv) => Promise<void> }) {
  const [q, setQ] = useState(''), [state, setState] = useState<Record<string, 'busy' | 'sent' | string>>({})
  const list = convs.filter(c => !c.left && titleOf(c).toLowerCase().includes(q.trim().toLowerCase()))
  return <Modal title="Forward to" onClose={onClose}>
    <label className="mx-search"><Search size={15} /><input autoFocus placeholder="Search chats" value={q} onChange={e => setQ(e.target.value)} /></label>
    <div className="mx-fwd">{list.map(c => { const s = state[c.id], other = c.members.find(m => m.id !== me); return <div key={c.id} className="mx-friend">
      <Avatar name={titleOf(c)} url={c.type === 'direct' ? other?.avatarUrl : null} photo={metas[c.id]?.photo} group={c.type === 'group'} />
      <span className="mx-friend-name"><strong>{titleOf(c)}</strong>{s && s !== 'busy' && s !== 'sent' && <em className="mx-danger">{s}</em>}</span>
      <button className="btn ghost sm" disabled={s === 'busy' || s === 'sent'} onClick={async () => { setState(x => ({ ...x, [c.id]: 'busy' })); try { await onSend(c); setState(x => ({ ...x, [c.id]: 'sent' })) } catch (e) { setState(x => ({ ...x, [c.id]: e instanceof Error ? e.message : 'Not sent' })) } }}>{s === 'busy' ? <Loader2 className="spin" size={14} /> : s === 'sent' ? <><Check size={13} /> Sent</> : 'Send'}</button>
    </div> })}{!list.length && <p className="mx-hint">No chat found.</p>}</div>
  </Modal>
}
export const shareFile = (file: FileInfo, convId: string) => api(`/api/messages/files/${file.id}`, { method: 'POST', json: { convId } })

// ---------- media center ----------
type Found = MediaItem & { conv: Conv }
type Tab = 'photos' | 'files' | 'voice' | 'links'
const tabOf = (i: MediaItem): Tab => i.link ? 'links' : i.file!.voice ? 'voice' : isPicture(i.file!) ? 'photos' : 'files'
const TABS: [Tab, string][] = [['photos', 'Photos'], ['files', 'Files'], ['voice', 'Voice'], ['links', 'Links']]
const NONE: Record<Tab, string> = { photos: 'No photos yet.', files: 'No files yet.', voice: 'No voice messages yet.', links: 'No links yet.' }
const STEP = 60

// Everything shared in one chat or in all of them. It is put together on this device from the decrypted messages:
// the server can't make such a list, because it doesn't know what is inside a message.
export function MediaCenter({ engine, convs, titleOf, start, onClose, onShow }: { engine: Engine; convs: Conv[]; titleOf: (c: Conv) => string; start: string | null; onClose: () => void; onShow: (convId: string, id: number) => void }) {
  const [scope, setScope] = useState(start ?? 'all'), [tab, setTab] = useState<Tab>('photos'), [q, setQ] = useState(''), [show, setShow] = useState(STEP)
  const [items, setItems] = useState<Record<string, MediaItem[]>>({}), [busy, setBusy] = useState(true), [view, setView] = useState<Found | null>(null)
  const list = useRef(convs); list.current = convs
  useEffect(() => {
    let stop = false
    setBusy(true)
    void (async () => {
      for (const c of list.current.filter(c => scope === 'all' || c.id === scope)) {
        if (stop) return
        try { const all = await engine.log(c.id).allMedia(x => { if (!stop) setItems(s => ({ ...s, [c.id]: x })) }); if (!stop) setItems(s => ({ ...s, [c.id]: all })) } catch { /* that chat is skipped */ }
      }
      if (!stop) setBusy(false)
    })()
    return () => { stop = true }
  }, [engine, scope])
  useEffect(() => { setShow(STEP) }, [scope, tab, q])
  const nameOf = useCallback((f: Found) => f.sender === engine.me.id ? 'You' : f.conv.members.find(m => m.id === f.sender)?.name ?? 'Someone', [engine.me.id])
  const found = useMemo(() => {
    const term = q.trim().toLowerCase()
    return convs.filter(c => scope === 'all' || c.id === scope).flatMap(c => (items[c.id] ?? []).map(i => ({ ...i, conv: c })))
      .filter(i => !term || (i.file?.name ?? i.link ?? '').toLowerCase().includes(term) || nameOf(i).toLowerCase().includes(term) || titleOf(i.conv).toLowerCase().includes(term))
      .sort((a, b) => b.at.localeCompare(a.at))
  }, [items, scope, q, convs, nameOf, titleOf])
  const count = (t: Tab) => found.filter(i => tabOf(i) === t).length
  const mine = found.filter(i => tabOf(i) === tab)
  const groups: [string, Found[]][] = []
  for (const i of mine.slice(0, show)) { const m = new Date(i.at).toLocaleDateString([], { month: 'long', year: 'numeric' }); if (groups.at(-1)?.[0] === m) groups.at(-1)![1].push(i); else groups.push([m, [i]]) }
  const where = (i: Found) => `${nameOf(i)}${scope === 'all' ? ` in ${titleOf(i.conv)}` : ''} · ${new Date(i.at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}, ${time(i.at)}`
  return <Modal title="Media center" wide onClose={onClose}>
    <div className="mx-mc-top">
      <select value={scope} onChange={e => setScope(e.target.value)} aria-label="Which chat"><option value="all">All chats</option>{convs.map(c => <option key={c.id} value={c.id}>{titleOf(c)}</option>)}</select>
      <label className="mx-search"><Search size={15} /><input placeholder="Search by file, person or chat" value={q} onChange={e => setQ(e.target.value)} /></label>
    </div>
    <div className="mx-mc-tabs" role="tablist">{TABS.map(([t, label]) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{label} <b>{count(t)}</b></button>)}</div>
    <div className="mx-mc-list">
      {groups.map(([m, l]) => <section key={m}><h3>{m}</h3>
        {tab === 'photos' ? <div className="mx-mc-grid">{l.map(i => <Thumb key={i.id} engine={engine} file={i.file!} title={where(i)} onClick={() => setView(i)} />)}</div>
          : l.map(i => i.link ? <div key={`${i.id}${i.link}`} className="mx-mc-row"><span className="mx-mc-ic"><LinkIcon size={18} /></span><span><a href={i.link} target="_blank" rel="noopener noreferrer">{i.link}</a><em title={full(i.at)}>{where(i)}</em></span><button className="mx-link" onClick={() => onShow(i.conv.id, i.id)}>Show in chat</button></div>
            : <FileRow key={i.id} engine={engine} item={i} where={where(i)} onShow={() => onShow(i.conv.id, i.id)} />)}
      </section>)}
      {mine.length > show && <button className="mx-older" onClick={() => setShow(s => s + STEP)}>Show more ({mine.length - show})</button>}
      {busy ? <div className="mx-empty"><Loader2 className="spin" size={20} /><p>Looking through your chats…</p></div> : !mine.length && <div className="mx-empty"><p>{q ? 'Nothing found.' : NONE[tab]}</p></div>}
    </div>
    {view && <Viewer engine={engine} item={view} where={where(view)} list={mine} onMove={setView} onClose={() => setView(null)} onShow={() => onShow(view.conv.id, view.id)} />}
  </Modal>
}
function Thumb({ engine, file, title, onClick }: { engine: Engine; file: FileInfo; title: string; onClick: () => void }) {
  const [url, setUrl] = useState<string | null>(null), [bad, setBad] = useState(false), box = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    let stop = false
    const io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { io.disconnect(); fileUrl(engine, file).then(u => { if (!stop) setUrl(u) }).catch(() => { if (!stop) setBad(true) }) } }, { rootMargin: '200px' })
    if (box.current) io.observe(box.current)
    return () => { stop = true; io.disconnect() }
  }, [engine, file])
  return <button ref={box} className="mx-mc-pic" title={`${file.name}\n${title}`} onClick={onClick}>{url ? <img src={url} alt={file.name} /> : bad ? <FileFill size={22} /> : null}</button>
}
function FileRow({ engine, item, where, onShow }: { engine: Engine; item: Found; where: string; onShow: () => void }) {
  const f = item.file!, [pct, setPct] = useState<number | null>(null), [err, setErr] = useState('')
  const save = async () => { setPct(0); setErr(''); try { await saveFile(engine, f, setPct) } catch (e) { setErr(e instanceof Error ? e.message : 'Could not download it.') } setPct(null) }
  return <div className="mx-mc-row"><span className="mx-mc-ic">{f.voice ? <MicFill size={18} /> : <FileFill size={18} />}</span>
    <span>{f.voice ? <VoiceBubble engine={engine} file={f} /> : <strong title={f.name}>{f.name}</strong>}<em title={full(item.at)}>{err || `${f.voice ? '' : `${sizeText(f.size)} · `}${where}`}</em></span>
    <button className="mx-link" onClick={onShow}>Show in chat</button>
    <button className="mx-icon" onClick={() => void save()} disabled={pct != null} title="Download">{pct != null ? <small>{Math.round(pct)}%</small> : <Download size={17} />}</button></div>
}
function Viewer({ engine, item, where, list, onMove, onClose, onShow }: { engine: Engine; item: Found; where: string; list: Found[]; onMove: (f: Found) => void; onClose: () => void; onShow: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => { let stop = false; setUrl(null); fileUrl(engine, item.file!).then(u => { if (!stop) setUrl(u) }).catch(() => {}); return () => { stop = true } }, [engine, item])
  useEffect(() => {
    const at = list.findIndex(i => i.id === item.id)
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } else if (e.key === 'ArrowRight' && list[at + 1]) onMove(list[at + 1]); else if (e.key === 'ArrowLeft' && list[at - 1]) onMove(list[at - 1]) }
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true)
  }, [item, list, onClose, onMove])
  return <div className="mx-viewer" onClick={onClose}><div className="mx-viewer-pic">{url ? <img src={url} alt={item.file!.name} onClick={e => e.stopPropagation()} /> : <Loader2 className="spin" size={28} />}</div>
    <footer onClick={e => e.stopPropagation()}><span><strong>{item.file!.name}</strong><em title={full(item.at)}>{where}</em></span><button className="btn ghost sm" onClick={onShow}>Show in chat</button><button className="btn primary sm" onClick={() => void saveFile(engine, item.file!)}><Download size={15} /> Download</button><button className="mx-icon" onClick={onClose} aria-label="Close"><X size={18} /></button></footer></div>
}


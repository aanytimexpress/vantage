'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Check, CheckCircle2, ClipboardPaste, Copy, ExternalLink, FolderOpen, Hourglass, Loader2, RefreshCw, Search, Trash2, UploadCloud, X } from 'lucide-react'
import { ToolHead } from '@/components/DropBox'
import { assetLink, isContestDesign, portfolioPage, readPortfolio } from '@/lib/portfolio-paste'
import { decodeSig, MAYBE, pictureSig, SAME, sigDistance } from '@/lib/picture-sig'
import './approved.css'

// Approved finder: drop the month's thumbnails, see which are approved on Adobe Stock and not in the sheet yet, and copy
// those rows for the sheet. The sheet itself is only read; pasting is done by people.
type Asset = { id: string; title: string; slug: string; thumb: string; sig: string; tab?: string | null }
type Work = { id: string; name: string; sig: string; mini: string }
type Data = { allowed: boolean; isSuper: boolean; open: boolean; updatedAt: string | null; sheetAt: string | null; assets: Asset[]; works: Work[] }
type View = 'ready' | 'check' | 'waiting' | 'sheet' | 'missing'
const API = '/api/approved'
const ENOUGH = 90 // one Adobe page holds 100; with fewer than this a thumbnail that isn't found says nothing
const when = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Dhaka' }).format(new Date(iso))
const post = async (body: unknown) => {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!r.ok) throw new Error((await r.json().catch(() => ({})) as { error?: string }).error ?? 'That didn’t work. Try again.')
}
const chunks = <T,>(list: T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n))
async function pool<T>(list: T[], n: number, work: (x: T) => Promise<void>) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) await work(list[i++]) })) }
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

type Found = { path: string; file: File }
async function readEntry(entry: FileSystemEntry, prefix = ''): Promise<Found[]> {
  if (entry.isFile) return [{ path: prefix + entry.name, file: await new Promise<File>((ok, bad) => (entry as FileSystemFileEntry).file(ok, bad)) }]
  const reader = (entry as FileSystemDirectoryEntry).createReader(), all: FileSystemEntry[] = []
  for (;;) { const part = await new Promise<FileSystemEntry[]>((ok, bad) => reader.readEntries(ok, bad)); if (!part.length) break; all.push(...part) }
  return (await Promise.all(all.map(e => readEntry(e, `${prefix}${entry.name}/`)))).flat()
}
// The thumbnails among the dropped files: every Thumbnail.jpg when there are any, otherwise every picture that isn't a preview.
function thumbnails(files: Found[]) {
  const pics = files.filter(f => /\.(jpe?g|png|webp)$/i.test(f.path) && !/(^|\/)(__MACOSX|\.)/.test(f.path)), base = (p: string) => p.split('/').pop()!
  const named = pics.filter(f => /^thumb/i.test(base(f.path)))
  return (named.length ? named : pics.filter(f => !/^preview/i.test(base(f.path)))).map(f => {
    const parts = f.path.split('/'), file = base(f.path).replace(/\.[^.]+$/, '')
    return { file: f.file, name: /^thumb(nail)?[\s_\d()-]*$/i.test(file) && parts.length > 1 ? parts[parts.length - 2] : file }
  })
}
async function mini(b: ImageBitmap) {
  const c = document.createElement('canvas'); c.width = 260; c.height = Math.round(260 * b.height / b.width)
  c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.6)
}

export default function ApprovedFinder() {
  const [data, setData] = useState<Data | null | undefined>(undefined)
  const [view, setView] = useState<View>('ready')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [off, setOff] = useState<Set<string>>(new Set()) // approved rows left out of the copy
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [over, setOver] = useState(false)
  const [updating, setUpdating] = useState(false)
  const input = useRef<HTMLInputElement>(null), folder = useRef<HTMLInputElement>(null)

  const load = useCallback(async (fresh = false) => {
    const d = await fetch(`${API}${fresh ? '?fresh=1' : ''}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)
    setData(d); if (d?.allowed && d.assets.length < ENOUGH) setUpdating(true)
  }, [])
  useEffect(() => { void load() }, [load])

  // The closest approved picture for each of my works.
  const rows = useMemo(() => {
    if (!data?.allowed) return []
    const sigs = data.assets.map(a => decodeSig(a.sig))
    return data.works.map(w => {
      const s = decodeSig(w.sig)
      let best = -1, d = 999
      sigs.forEach((x, i) => { const n = sigDistance(s, x); if (n < d) { d = n; best = i } })
      const asset = d <= MAYBE ? data.assets[best] : null
      const state: View = !asset ? 'waiting' : d > SAME ? 'check' : asset.tab ? 'sheet' : 'ready'
      return { work: w, asset, state }
    })
  }, [data])
  // After a drop or a paste, show the first tab that has something, never an empty one.
  const settle = useRef(true)
  useEffect(() => {
    if (!settle.current || !rows.length) return
    settle.current = false
    setView((['ready', 'check', 'waiting', 'sheet'] as View[]).find(v => rows.some(r => r.state === v)) ?? 'ready')
  }, [rows])
  if (data === undefined) return <main className="home"><div className="home-wrap"><p className="admin-empty"><Loader2 className="spin" size={18} /> Loading…</p></div></main>
  if (!data?.allowed) return <main className="home"><div className="home-wrap af"><ToolHead title="Approved Finder" /><div className="tu-box af-no"><strong>For the ContestDesign team only</strong><p>Your account must be linked to your name in Team hours. Ask the admin to link it.</p><Link className="btn primary" href="/">Home</Link></div></div></main>

  const sheetOk = Boolean(data.sheetAt), thin = data.assets.length < ENOUGH
  const of = (v: View) => rows.filter(r => r.state === v)
  const missing = sheetOk ? data.assets.filter(a => !a.tab) : []
  const count: Record<View, number> = { ready: of('ready').length, check: of('check').length, waiting: of('waiting').length, sheet: of('sheet').length, missing: missing.length }

  const take = async (found: Found[]) => {
    const list = thumbnails(found).slice(0, 500)
    if (!list.length) { setMsg({ ok: false, text: 'No thumbnails found in there.' }); return }
    setMsg(null)
    const items: { name: string; sig: string; mini: string }[] = []
    let done = 0, bad = 0
    await pool(list, 4, async f => {
      try { const b = await createImageBitmap(f.file); items.push({ name: f.name, sig: await pictureSig(b), mini: await mini(b) }); b.close() } catch { bad++ }
      setBusy(`Reading ${++done} of ${list.length}`)
    })
    try {
      for (const part of chunks(items, 40)) await post({ action: 'works', items: part })
      settle.current = true; await load()
      setMsg({ ok: !bad && !thin, text: `${items.length} thumbnail${items.length === 1 ? '' : 's'} ${thin ? 'added' : 'checked'}${bad ? `, ${bad} could not be read` : ''}.${thin ? ' Now load the Adobe list above, so they can be found.' : ''}` })
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }) } finally { setBusy('') }
  }
  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault(); setOver(false)
    const entries = [...e.dataTransfer.items].map(i => i.kind === 'file' ? i.webkitGetAsEntry?.() : null).filter(Boolean) as FileSystemEntry[]
    setBusy('Reading…')
    await take((await Promise.all(entries.map(x => readEntry(x)))).flat()).finally(() => setBusy(''))
  }
  const fromInput = (files: FileList | null) => { if (files?.length) void take([...files].map(f => ({ path: f.webkitRelativePath || f.name, file: f }))) }

  // The copied portfolio page: new templates get their fingerprint from the picture on it, and are shared with the team.
  const onPaste = async (e: React.ClipboardEvent) => {
    e.preventDefault()
    const html = e.clipboardData.getData('text/html'), text = e.clipboardData.getData('text/plain')
    const source = html.includes('/templates/') ? html : text
    const all = readPortfolio(source)
    if (!all.length || !isContestDesign(source)) { setMsg({ ok: false, text: 'That is not the ContestDesign page. Open the page, press Ctrl+A, Ctrl+C, then paste here.' }); return }
    const have = new Set(data.assets.map(a => a.id)), fresh = all.filter(a => !have.has(a.id))
    if (!fresh.length) { setMsg({ ok: true, text: `All ${all.length} on that page were already here. The list is up to date.` }); return }
    const items: (typeof fresh[number] & { sig: string })[] = []
    let done = 0
    await pool(fresh, 6, async a => {
      try { const r = await fetch(a.thumb); if (r.ok) items.push({ ...a, sig: await pictureSig(await r.blob()) }) } catch { /* counted below */ }
      setBusy(`Adding ${++done} of ${fresh.length}`)
    })
    try {
      for (const part of chunks(items, 100)) await post({ action: 'assets', items: part })
      settle.current = true; await load()
      const lost = fresh.length - items.length
      setMsg({ ok: !lost, text: `${items.length} new approved added${lost ? `, ${lost} pictures did not load: paste again` : fresh.length === all.length ? '. Paste the next page too' : '. The list is up to date'}.` })
    } catch (x) { setMsg({ ok: false, text: (x as Error).message }) } finally { setBusy('') }
  }

  // Product ID (with its link) and Item Name, the first two columns of the sheet.
  const copy = async (list: Asset[]) => {
    const unique = [...new Map(list.map(a => [a.id, a])).values()]
    const html = `<table>${unique.map(a => `<tr><td><a href="${esc(assetLink(a))}">${a.id}</a></td><td>${esc(a.title)}</td></tr>`).join('')}</table>`
    const plain = unique.map(a => `${a.id}\t${a.title.replace(/[\t\n]/g, ' ')}`).join('\n')
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) })])
      setMsg({ ok: true, text: `${unique.length} row${unique.length === 1 ? '' : 's'} copied. Click the first empty Product ID cell in the sheet and press Ctrl+V.` })
    } catch { setMsg({ ok: false, text: 'The browser did not allow copying. Click the page once and try again.' }) }
  }
  const forget = async (ids: string[]) => { await post({ action: 'forget', ids }).catch(() => {}); await load() }
  const flip = (set: Set<string>, id: string) => { const n = new Set(set); if (n.has(id)) n.delete(id); else n.add(id); return n }
  const ready = of('ready').filter(r => !off.has(r.work.id)).map(r => r.asset!)
  const chosen = view === 'ready' ? ready : view === 'missing' ? missing.filter(a => picked.has(a.id)) : view === 'check' ? of('check').filter(r => picked.has(r.asset!.id)).map(r => r.asset!) : []
  const TABS: [View, string][] = [['ready', 'Approved'], ['check', 'Please check'], ['waiting', thin ? 'Not checked yet' : 'Not found'], ['sheet', 'Already in sheet'], ['missing', 'All missing from sheet']]
  const slim = data.works.length > 0 || thin

  const guide = <div className="af-update">
    <ol>
      <li><b>1</b><span>Open the page<span className="af-pages">{[1, 2, 3, 4].map(n => <a key={n} className="btn ghost sm" href={portfolioPage(n)} target="_blank" rel="noopener noreferrer">Page {n} <ExternalLink size={13} /></a>)}</span></span></li>
      <li><b>2</b><span>Press <kbd>Ctrl</kbd>+<kbd>A</kbd>, then <kbd>Ctrl</kbd>+<kbd>C</kbd></span></li>
      <li><b>3</b><span>Come back, click the box and press <kbd>Ctrl</kbd>+<kbd>V</kbd></span></li>
    </ol>
    <div className="af-paste" contentEditable suppressContentEditableWarning role="textbox" aria-label="Paste the Adobe page here" tabIndex={0} onPaste={e => void onPaste(e)} onBeforeInput={e => e.preventDefault()} onDrop={e => e.preventDefault()}><span contentEditable={false}><ClipboardPaste size={20} /> {busy || 'Click here, then Ctrl+V'}</span></div>
  </div>

  return <main className="home">
    <div className="home-wrap af">
      <ToolHead title="Approved Finder" />
      {thin && <section className="tu-box af-first"><h2>First, load the approved list from Adobe</h2>{guide}</section>}
      <section className="tu-box">
        <div className={`tu-drop${over ? ' over' : ''}${slim ? ' small' : ''}`} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => void onDrop(e)}>
          <span className="tu-icon">{busy ? <Loader2 className="spin" aria-hidden="true" /> : <UploadCloud aria-hidden="true" />}</span>
          <strong>{busy || (data.works.length ? 'Drop more thumbnails' : 'Drop your thumbnails')}</strong>
          {!busy && <div className="af-pick"><button className={`btn ${slim ? 'ghost sm' : 'primary'}`} onClick={() => folder.current?.click()}><FolderOpen size={16} /> Choose folder</button><button className={`btn ghost${slim ? ' sm' : ''}`} onClick={() => input.current?.click()}>Choose images</button></div>}
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={e => { fromInput(e.target.files); e.target.value = '' }} />
          <input ref={folder} type="file" multiple hidden {...{ webkitdirectory: '', directory: '' }} onChange={e => { fromInput(e.target.files); e.target.value = '' }} />
        </div>
        <div className="tu-foot af-foot">
          {!thin && <button className={`btn ghost sm${updating ? ' on' : ''}`} aria-expanded={updating} onClick={() => setUpdating(v => !v)}><RefreshCw size={15} /> Update Adobe list</button>}
          <span>{data.updatedAt ? `${data.assets.length} approved, last added ${when(data.updatedAt)}` : 'Empty: add the Adobe list first'}</span>
          <span className={sheetOk ? '' : 'bad'}>{sheetOk ? `Sheet read ${when(data.sheetAt!)}` : 'The sheet could not be read'} <button onClick={() => { setBusy('Reading the sheet…'); void load(true).finally(() => setBusy('')) }}>Read again</button></span>
          {data.isSuper && <label className="md2-switch af-open"><input type="checkbox" checked={data.open} onChange={e => { void post({ action: 'open', open: e.target.checked }).then(() => load()) }} /><i aria-hidden="true" /><span>Open to the team</span></label>}
        </div>
        {!thin && updating && guide}
      </section>

      {msg && <p className={`af-msg${msg.ok ? '' : ' bad'}`} role="status">{msg.ok ? <CheckCircle2 size={17} /> : <AlertTriangle size={17} />} {msg.text}<button onClick={() => setMsg(null)} aria-label="Close"><X size={15} /></button></p>}
      {!sheetOk && data.assets.length > 0 && <p className="af-msg bad"><AlertTriangle size={17} /> The sheet could not be read, so rows already in it are not marked.</p>}

      {(data.works.length > 0 || missing.length > 0) && <>
        <div className="af-bar">
          <div className="md2-seg af-seg" role="tablist">{TABS.map(([v, label]) => <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => { setView(v); setPicked(new Set()) }}>{label} <em>{count[v]}</em></button>)}</div>
          {['ready', 'check', 'missing'].includes(view) && <button className="btn primary" disabled={!chosen.length} onClick={() => void copy(chosen)}><Copy size={16} /> Copy {chosen.length} for the sheet</button>}
          {view === 'missing' && missing.length > 0 && <button className="btn ghost" onClick={() => setPicked(picked.size === missing.length ? new Set() : new Set(missing.map(a => a.id)))}>{picked.size === missing.length ? 'Select none' : 'Select all'}</button>}
          {view === 'sheet' && count.sheet > 0 && <button className="btn ghost" onClick={() => void forget(of('sheet').map(r => r.work.id))}><Trash2 size={15} /> Clear these</button>}
        </div>
        {view === 'waiting' && count.waiting > 0 && <p className="af-note">{thin ? `Only ${data.assets.length} approved designs are loaded, so these could not be checked.` : `Not among the ${data.assets.length} approved designs loaded. An older one? Load the next Adobe pages.`}</p>}
        {!count[view] && <p className="af-empty">{view === 'waiting' ? <Hourglass size={18} /> : <Search size={18} />} {view === 'ready' ? 'Nothing new to add to the sheet.' : 'Nothing here.'}</p>}
        <ul className="af-grid">
          {view === 'missing' ? missing.map(a => <li key={a.id} className={picked.has(a.id) ? 'on' : ''}>
            <button className="af-one" aria-pressed={picked.has(a.id)} onClick={() => setPicked(p => flip(p, a.id))}><img src={a.thumb} alt="" loading="lazy" />{picked.has(a.id) && <i><Check size={16} /></i>}</button>
            <Info a={a} /></li>)
            : of(view).map(r => {
              const on = view === 'ready' ? !off.has(r.work.id) : view === 'check' && picked.has(r.asset!.id)
              return <li key={r.work.id} className={on ? 'on' : ''}>
                <button className="af-two" disabled={view !== 'ready' && view !== 'check'} aria-pressed={on} onClick={() => view === 'ready' ? setOff(o => flip(o, r.work.id)) : setPicked(p => flip(p, r.asset!.id))}>
                  <span><img src={r.work.mini} alt="" /><em>Yours</em></span>{r.asset && <span><img src={r.asset.thumb} alt="" loading="lazy" /><em>Adobe</em></span>}{on && <i><Check size={16} /></i>}</button>
                {r.asset ? <Info a={r.asset} /> : <div className="af-info"><strong>{r.work.name}</strong></div>}
                <button className="af-x" onClick={() => void forget([r.work.id])} aria-label={`Remove ${r.work.name}`}><X size={14} /></button>
              </li>
            })}
        </ul>
      </>}
    </div>
  </main>
}

function Info({ a }: { a: Asset }) {
  return <div className="af-info"><strong title={a.title}>{a.title}</strong><a href={assetLink(a)} target="_blank" rel="noopener noreferrer">{a.id} <ExternalLink size={12} /></a>{a.tab && <span>In the sheet: {a.tab}</span>}</div>
}

'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, ChevronDown, Download, FileSearch, FolderOpen, Info, Loader2, Lock, Settings2, ShieldCheck, Trash2, UploadCloud, XCircle } from 'lucide-react'
import type { Issue, Mark, Options, TemplateFacts } from '@/lib/file-review/types'
import { GROUPS, MANUAL, CATEGORY_NAMES, PRINT_CATEGORIES, SCREEN_CATEGORIES, type Group } from '@/lib/file-review/rules'
import { evaluate, csvFileIssues, parseCsv, rowIssues, type CsvRow } from '@/lib/file-review/evaluate'
import { classify, displayFamily, key as fontKey } from '@/lib/file-review/fonts'
import '../tools/tools.css'
import './file-review.css'

type Settings = { usable: boolean; brands: string[]; words: string[]; adobe: string[]; notAdobe: string[] }
type Access = { canUse: boolean; isSuper: boolean; signedIn: boolean; settings: Partial<Settings> }
type Item = { id: string; facts: TemplateFacts | null; status: 'waiting' | 'working' | 'done' | 'error'; step: string; opts: Options; ticks: Record<string, boolean>; error?: string }
type Queued = { id: string; key: string; make: () => Promise<import('@/lib/file-review/read').Source> }

const lookedUp = { adobe: new Set<string>(), notAdobe: new Set<string>() }
const uid = () => Math.random().toString(36).slice(2, 10)
const fileOf = (entry: FileSystemFileEntry) => new Promise<File>((res, rej) => entry.file(res, rej))
async function readDir(dir: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = dir.createReader(), out: FileSystemEntry[] = []
  for (;;) { const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej)); if (!batch.length) break; out.push(...batch) }
  return out
}
// All files under a folder, with paths relative to it.
async function walk(dir: FileSystemDirectoryEntry, prefix = ''): Promise<{ path: string; blob: Blob }[]> {
  const out: { path: string; blob: Blob }[] = []
  for (const e of await readDir(dir)) {
    if (e.isFile) out.push({ path: prefix + e.name, blob: await fileOf(e as FileSystemFileEntry) })
    else if (e.isDirectory) out.push(...await walk(e as FileSystemDirectoryEntry, `${prefix}${e.name}/`))
  }
  return out
}
const TEMPLATE = /\.(psdt|ait|indt|psd|ai|indd)$/i
const levelIcon = (l: Issue['level']) => l === 'fail' ? <XCircle size={15} aria-hidden="true" /> : l === 'warn' ? <AlertTriangle size={15} aria-hidden="true" /> : <Info size={15} aria-hidden="true" />

export default function FileReviewClient() {
  const [access, setAccess] = useState<Access | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [csv, setCsv] = useState<{ name: string; rows: CsvRow[]; issues: Issue[] } | null>(null)
  const [speller, setSpeller] = useState<Awaited<ReturnType<typeof import('@/lib/file-review/text').loadSpeller>>>(null)
  const [past, setPast] = useState<{ key: string; hash: string }[]>([])
  const [, bump] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const queue = useRef<Queued[]>([])
  const running = useRef(false)
  const pickZip = useRef<HTMLInputElement>(null)
  const pickFolder = useRef<HTMLInputElement>(null)

  const loadAccess = useCallback(async () => {
    const a = await fetch('/api/file-review/settings').then(r => r.json()).catch(() => null) as Access | null
    setAccess(a ?? { canUse: false, isSuper: false, signedIn: false, settings: {} })
    if (a?.canUse) setSettings(a.settings as Settings)
  }, [])
  useEffect(() => { loadAccess() }, [loadAccess])
  useEffect(() => {
    if (!access?.canUse) return
    import('@/lib/file-review/text').then(m => m.loadSpeller()).then(setSpeller)
    fetch('/api/file-review/hashes').then(r => r.json()).then(d => setPast(d.hashes ?? [])).catch(() => {})
  }, [access?.canUse])

  const update = (id: string, change: Partial<Item>) => setItems(list => list.map(i => i.id === id ? { ...i, ...change } : i))

  // One template at a time: read it, look its fonts up on fonts.adobe.com, ask the AI about logos.
  const run = useCallback(async () => {
    if (running.current) return
    running.current = true
    const { readSource } = await import('@/lib/file-review/read')
    const { smallBase64, bitmapFrom } = await import('@/lib/file-review/image')
    while (queue.current.length) {
      const q = queue.current.shift()!
      update(q.id, { status: 'working', step: 'Opening' })
      try {
        const src = await q.make()
        const facts = await readSource(src, step => update(q.id, { step }))
        // Fonts not decided yet: look them up on fonts.adobe.com.
        const names = (facts.doc?.fonts ?? []).map(f => f.name).filter(n => classify(n, { adobe: [...lookedUp.adobe], notAdobe: [...lookedUp.notAdobe] }) === 'unknown')
        if (names.length) {
          update(q.id, { step: 'Looking fonts up on fonts.adobe.com' })
          const res = await fetch('/api/file-review/fonts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ families: names.map(displayFamily) }) }).then(r => r.json()).catch(() => ({ fonts: [] }))
          for (const f of res.fonts ?? []) { if (f.adobe === true) lookedUp.adobe.add(f.key); if (f.adobe === false) lookedUp.notAdobe.add(f.key) }
        }
        // Logos: the preview and the first pages, as small copies.
        update(q.id, { step: 'Looking for logos (AI)' })
        const ask = async (src: CanvasImageSource & { width: number; height: number }) => {
          const image = await smallBase64(src)
          const r = await fetch('/api/file-review/logos', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image }) }).then(x => x.json()).catch(() => ({}))
          return r as { logos?: { name: string; box: { x: number; y: number; w: number; h: number } }[]; unavailable?: string }
        }
        let aiNote = ''
        for (const img of [facts.preview, facts.thumb]) {
          if (!img?.url) continue
          const bmp = await bitmapFrom(await fetch(img.url).then(r => r.blob()))
          if (!bmp) continue
          const r = await ask(bmp); bmp.close()
          if (r.unavailable) { aiNote = r.unavailable; break }
          img.logos = (r.logos ?? []).map(l => ({ name: l.name, box: { x: l.box.x * img.width, y: l.box.y * img.height, w: l.box.w * img.width, h: l.box.h * img.height } }))
          if (img === facts.preview) break // the thumbnail usually shows the same design
        }
        if (!aiNote && facts.doc) {
          facts.doc.logos = []
          for (const p of facts.doc.pages.slice(0, 4)) {
            if (!p.url) continue
            const bmp = await bitmapFrom(await fetch(p.url).then(r => r.blob()))
            if (!bmp) continue
            const r = await ask(bmp); bmp.close()
            if (r.unavailable) { aiNote = r.unavailable; break }
            facts.doc.logos.push(...(r.logos ?? []).map(l => ({ page: p.index, name: l.name, box: { x: l.box.x * p.width, y: l.box.y * p.height, w: l.box.w * p.width, h: l.box.h * p.height } })))
          }
        }
        if (aiNote && facts.doc) facts.doc.note = [facts.doc.note, `Logo check skipped: ${aiNote}`].filter(Boolean).join(' ')
        // Print or digital: from the file's color mode first.
        const output: Options['output'] = facts.doc?.colorMode === 'CMYK' ? 'print' : facts.doc?.colorMode === 'RGB' ? 'screen' : 'screen'
        setItems(list => list.map(i => i.id === q.id ? { ...i, facts, status: 'done', step: '', opts: { ...i.opts, output } } : i))
      } catch (e) {
        update(q.id, { status: 'error', step: '', error: e instanceof Error ? e.message : 'This one could not be read.' })
      }
    }
    running.current = false
  }, [])

  const enqueue = (list: Queued[]) => {
    if (!list.length) return
    setItems(prev => [...prev, ...list.map(q => ({ id: q.id, facts: null, status: 'waiting' as const, step: 'Waiting', opts: { output: 'screen' as const, category: '' }, ticks: {} }))])
    queue.current.push(...list)
    run()
  }

  // Dropped or chosen files: ZIPs, folders (one template each, or a parent folder of template folders), a metadata
  // CSV, and PDF exports of InDesign files (matched to their ZIP by name).
  const take = async (files: File[], dirs: FileSystemDirectoryEntry[]) => {
    setError('')
    const add: Queued[] = []
    const pdfs = files.filter(f => /\.pdf$/i.test(f.name))
    for (const f of files) {
      if (/\.zip$/i.test(f.name)) {
        const base = f.name.replace(/\.zip$/i, '').toLowerCase()
        const companion = pdfs.find(p => p.name.replace(/\.pdf$/i, '').toLowerCase() === base)
        add.push({ id: uid(), key: f.name, make: async () => { const { zipSource } = await import('@/lib/file-review/read'); const s = await zipSource(f); if (companion) s.companion = companion; return s } })
      } else if (/\.csv$/i.test(f.name)) {
        const text = await f.text()
        const { rows } = parseCsv(text)
        setCsv({ name: f.name, rows, issues: csvFileIssues(text, f.size) })
      }
    }
    for (const d of dirs) {
      const all = await walk(d)
      const top = all.filter(x => !x.path.includes('/'))
      const csvFile = all.find(x => /\.csv$/i.test(x.path))
      if (csvFile) { const text = await csvFile.blob.text(); setCsv({ name: csvFile.path, rows: parseCsv(text).rows, issues: csvFileIssues(text, csvFile.blob.size) }) }
      if (top.some(x => TEMPLATE.test(x.path))) { add.push({ id: uid(), key: d.name, make: async () => ({ key: d.name, kind: 'folder', files: all }) }); continue }
      // A parent folder: every sub folder that holds a template, and every ZIP.
      const groups = new Map<string, { path: string; blob: Blob }[]>()
      for (const x of all) {
        if (/\.zip$/i.test(x.path)) { const file = new File([x.blob], x.path.split('/').pop()!); add.push({ id: uid(), key: file.name, make: async () => { const { zipSource } = await import('@/lib/file-review/read'); return zipSource(file) } }); continue }
        const parts = x.path.split('/')
        if (parts.length < 2) continue
        const folder = parts.slice(0, -1).join('/')
        groups.set(folder, [...(groups.get(folder) ?? []), { path: parts[parts.length - 1], blob: x.blob }])
      }
      for (const [folder, files] of groups) if (files.some(x => TEMPLATE.test(x.path))) add.push({ id: uid(), key: folder.split('/').pop()!, make: async () => ({ key: folder.split('/').pop()!, kind: 'folder', files }) })
    }
    if (!add.length && !files.some(f => /\.csv$/i.test(f.name))) setError('No template ZIP or folder found. Drop the ZIPs, or the folders with the template, Thumbnail.jpg and Preview1.jpg.')
    enqueue(add)
  }
  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault(); setDragging(false)
    if (!access?.canUse) return
    const files: File[] = [], dirs: FileSystemDirectoryEntry[] = []
    for (const it of Array.from(e.dataTransfer.items)) {
      const entry = it.webkitGetAsEntry?.()
      if (entry?.isDirectory) dirs.push(entry as FileSystemDirectoryEntry)
      else { const f = it.getAsFile(); if (f) files.push(f) }
    }
    take(files, dirs)
  }
  const onFolderPick = (list: FileList | null) => {
    if (!list?.length) return
    // <input webkitdirectory>: files carry their path; group by the top folder chosen.
    const all = Array.from(list).map(f => ({ path: (f as File & { webkitRelativePath: string }).webkitRelativePath, blob: f as Blob }))
    const root = all[0].path.split('/')[0]
    const rel = all.map(x => ({ path: x.path.slice(root.length + 1), blob: x.blob }))
    const top = rel.filter(x => !x.path.includes('/'))
    if (top.some(x => TEMPLATE.test(x.path))) { enqueue([{ id: uid(), key: root, make: async () => ({ key: root, kind: 'folder', files: rel }) }]); return }
    const groups = new Map<string, { path: string; blob: Blob }[]>()
    const zips: Queued[] = []
    for (const x of rel) {
      if (/\.zip$/i.test(x.path)) { const file = new File([x.blob], x.path.split('/').pop()!); zips.push({ id: uid(), key: file.name, make: async () => { const { zipSource } = await import('@/lib/file-review/read'); return zipSource(file) } }); continue }
      if (/\.csv$/i.test(x.path)) { x.blob.text().then(text => setCsv({ name: x.path, rows: parseCsv(text).rows, issues: csvFileIssues(text, x.blob.size) })); continue }
      const parts = x.path.split('/')
      if (parts.length < 2) continue
      const folder = parts.slice(0, -1).join('/')
      groups.set(folder, [...(groups.get(folder) ?? []), { path: parts[parts.length - 1], blob: x.blob }])
    }
    enqueue([...zips, ...[...groups].filter(([, f]) => f.some(x => TEMPLATE.test(x.path))).map(([folder, files]) => ({ id: uid(), key: folder.split('/').pop()!, make: async () => ({ key: folder.split('/').pop()!, kind: 'folder' as const, files }) }))])
  }

  // Results: worked out again whenever settings, choices or the CSV change.
  const lists = useMemo(() => ({ adobe: [...(settings?.adobe ?? []), ...lookedUp.adobe], notAdobe: [...(settings?.notAdobe ?? []), ...lookedUp.notAdobe].filter(k => !(settings?.adobe ?? []).includes(k)) }), [settings, items])
  const results = useMemo(() => {
    const done = items.filter(i => i.facts)
    const batch = done.map(i => ({ key: i.facts!.key, hash: i.facts!.thumb?.hash ?? i.facts!.preview?.hash ?? '' })).filter(x => x.hash)
    const others = [...batch, ...past.filter(p => !batch.some(b => b.key === p.key))]
    return new Map(done.map(i => {
      const f = i.facts!
      const cfg = { brands: settings?.brands ?? [], allowWords: new Set(settings?.words ?? []), fonts: lists, speller, others }
      let issues = evaluate(f, i.opts, cfg)
      if (csv) {
        const zipName = f.kind === 'zip' ? f.key : `${f.key}.zip`
        const row = csv.rows.find(r => (Object.entries(r).find(([k]) => k.toLowerCase() === 'filename')?.[1] ?? '') === zipName)
          ?? csv.rows.find(r => (Object.entries(r).find(([k]) => k.toLowerCase() === 'filename')?.[1] ?? '').toLowerCase().replace(/\.zip$/, '') === zipName.toLowerCase().replace(/\.zip$/, ''))
        issues = [...issues, ...rowIssues(row ?? null, f, i.opts, csv.rows)]
      }
      return [i.id, issues]
    }))
  }, [items, settings, lists, speller, past, csv])

  // Save thumbnail fingerprints of finished reviews, so later batches can be compared with them.
  const saved = useRef(new Set<string>())
  useEffect(() => {
    const fresh = items.filter(i => i.facts && !saved.current.has(i.id)).map(i => ({ id: i.id, key: i.facts!.key, hash: i.facts!.thumb?.hash ?? i.facts!.preview?.hash ?? '' })).filter(x => x.hash)
    if (!fresh.length) return
    fresh.forEach(f => saved.current.add(f.id))
    fetch('/api/file-review/hashes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items: fresh.map(({ key, hash }) => ({ key, hash })) }) }).catch(() => {})
  }, [items])

  const putSettings = async (body: Record<string, unknown>) => {
    const r = await fetch('/api/file-review/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(x => x.json()).catch(() => null)
    if (r?.settings) setSettings(r.settings)
    else setError(r?.error ?? 'That could not be saved.')
  }
  const approve = (a: NonNullable<Issue['approve']>) => {
    if (a.kind === 'word') putSettings({ addWord: a.value })
    else { lookedUp.notAdobe.delete(fontKey(displayFamily(a.value))); putSettings({ font: { name: displayFamily(a.value), adobe: true } }) }
  }

  const reset = () => {
    for (const i of items) {
      const f = i.facts
      if (!f) continue
      for (const u of [f.thumb?.url, f.preview?.url, ...(f.doc?.pages ?? []).map(p => p.url)]) if (u) URL.revokeObjectURL(u)
    }
    queue.current = []; setItems([]); setCsv(null)
  }
  const report = () => {
    const rows = [['Template', 'Group', 'Level', 'Issue', 'Details']]
    for (const i of items) {
      if (!i.facts) continue
      const issues = results.get(i.id) ?? []
      if (!issues.some(x => x.level !== 'info')) rows.push([i.facts.key, '', 'ready', 'No issues found by the automatic checks', ''])
      for (const x of issues) rows.push([i.facts.key, GROUPS.find(g => g.id === x.group)?.label ?? x.group, x.level, x.title, x.detail ?? ''])
      for (const m of MANUAL) if (!m.apps || m.apps.includes(i.facts.template?.ext as 'psdt')) rows.push([i.facts.key, GROUPS.find(g => g.id === m.group)?.label ?? '', i.ticks[m.id] ? 'checked' : 'not checked', m.text, 'Manual check'])
    }
    const text = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a'); a.href = url; a.download = `file-review-${new Date().toISOString().slice(0, 10)}.csv`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 3000)
  }

  const done = items.filter(i => i.status === 'done')
  const ready = done.filter(i => !(results.get(i.id) ?? []).some(x => x.level === 'fail')).length
  const busy = items.some(i => i.status === 'working' || i.status === 'waiting')

  return <main className="home">
    <div className="home-wrap tool-page fr">
      <section className="head"><div>
        <p className="crumb">Stock Contributor Tools</p>
        <h1><FileSearch size={26} aria-hidden="true" /> File review</h1>
        <p>Check Adobe Stock design templates before you upload: the main file (PSDT, AIT, INDT), Thumbnail.jpg and Preview1.jpg. Every problem is marked in red where it sits in the design.</p>
      </div>
      {access?.isSuper && <button className="btn ghost sm" onClick={() => setShowSettings(v => !v)}><Settings2 size={15} aria-hidden="true" /> Settings</button>}
      </section>

      {access?.isSuper && showSettings && settings && <SettingsPanel settings={settings} onSave={putSettings} />}

      {access && !access.canUse && <div className="fr-locked">
        <Lock size={22} aria-hidden="true" />
        <div><strong>View only</strong><p>File review is open to the site admin for now. You can see below what it checks; uploading and checking files will open to accounts later.</p></div>
      </div>}

      {access?.canUse && <>
        <div className={`drop${dragging ? ' over' : ''}`} onDragOver={e => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
          <UploadCloud size={34} aria-hidden="true" />
          <strong>Drop template ZIPs or folders here</strong>
          <span>One ZIP or folder per template (template file, Thumbnail.jpg, Preview1.jpg). Add the metadata CSV to check it too. For InDesign, a PDF export with the same name gives red marks on the pages. Files stay on your computer; small copies of the preview and pages go to the AI logo check.</span>
          <div className="fr-pick">
            <button className="btn primary sm" onClick={() => pickZip.current?.click()}><UploadCloud size={15} aria-hidden="true" /> Choose ZIPs</button>
            <button className="btn ghost sm" onClick={() => pickFolder.current?.click()}><FolderOpen size={15} aria-hidden="true" /> Choose folder</button>
          </div>
          <input ref={pickZip} type="file" multiple accept=".zip,.csv,.pdf" hidden onChange={e => { take(Array.from(e.target.files ?? []), []); e.target.value = '' }} />
          <input ref={pickFolder} type="file" hidden {...{ webkitdirectory: '', directory: '' }} onChange={e => { onFolderPick(e.target.files); e.target.value = '' }} />
        </div>
        {error && <div className="alert" role="alert"><div><strong>That didn’t work</strong><p>{error}</p></div></div>}
        {csv && <div className="adm-box fr-csv"><strong>Metadata CSV: {csv.name}</strong> <span className="muted">{csv.rows.length} rows</span>
          {csv.issues.map(i => <p key={i.id} className={`fr-lv ${i.level}`}>{levelIcon(i.level)} {i.title}{i.detail ? ` ${i.detail}` : ''}</p>)}
          <button className="btn ghost sm" onClick={() => setCsv(null)}>Remove CSV</button></div>}

        {items.length > 0 && <section className="adm-cards">
          <div className="stat"><span>Templates</span><strong>{items.length}</strong></div>
          <div className="stat"><span>Ready</span><strong className="fr-good">{ready}</strong></div>
          <div className="stat"><span>Need fixes</span><strong className="fr-bad">{done.length - ready}</strong></div>
          <div className="stat fr-actions"><span>Report</span><div><button className="btn ghost sm" onClick={report} disabled={!done.length}><Download size={14} aria-hidden="true" /> CSV</button><button className="btn ghost sm" onClick={reset} disabled={busy}><Trash2 size={14} aria-hidden="true" /> Clear</button></div></div>
        </section>}

        {items.map(i => <TemplateCard key={i.id} item={i} issues={results.get(i.id) ?? []} isSuper={!!access.isSuper} lists={lists}
          onOpts={opts => update(i.id, { opts })} onTick={(id, v) => update(i.id, { ticks: { ...i.ticks, [id]: v } })} onApprove={approve} onRemove={() => setItems(l => l.filter(x => x.id !== i.id))} onRefresh={() => bump(n => n + 1)} />)}
      </>}

      <WhatItChecks />
    </div>
  </main>
}

function TemplateCard({ item, issues, isSuper, lists, onOpts, onTick, onApprove, onRemove }: {
  item: Item; issues: Issue[]; isSuper: boolean; lists: { adobe: string[]; notAdobe: string[] }
  onOpts: (o: Options) => void; onTick: (id: string, v: boolean) => void; onApprove: (a: NonNullable<Issue['approve']>) => void; onRemove: () => void; onRefresh: () => void
}) {
  const f = item.facts
  const [view, setView] = useState<string>('preview')
  const [focus, setFocus] = useState<string | null>(null)
  const [open, setOpen] = useState(true)
  if (!f) return <article className="fr-card"><header className="fr-top">
    <div className="fr-name"><strong>{item.status === 'error' ? 'Could not be read' : 'Reading…'}</strong><em>{item.error ?? item.step}</em></div>
    {item.status === 'error' ? <button className="btn ghost sm" onClick={onRemove}>Remove</button> : <Loader2 className="spin" size={18} aria-hidden="true" />}
  </header></article>

  const fails = issues.filter(i => i.level === 'fail').length, warns = issues.filter(i => i.level === 'warn').length
  const ext = (f.template?.ext ?? '') as 'psdt' | 'ait' | 'indt'
  const manual = MANUAL.filter(m => !m.apps || m.apps.includes(ext))
  const ticked = manual.filter(m => item.ticks[m.id]).length
  const views: { id: string; label: string; url: string; w: number; h: number; target: Mark['kind']; page?: number }[] = []
  if (f.preview) views.push({ id: 'preview', label: 'Preview1.jpg', url: f.preview.url, w: f.preview.width, h: f.preview.height, target: 'preview' })
  if (f.thumb) views.push({ id: 'thumb', label: 'Thumbnail.jpg', url: f.thumb.url, w: f.thumb.width, h: f.thumb.height, target: 'thumb' })
  for (const p of f.doc?.pages ?? []) if (p.url) views.push({ id: `p${p.index}`, label: p.label, url: p.url, w: p.width, h: p.height, target: 'page', page: p.index })
  const current = views.find(v => v.id === view) ?? views[0]
  const marksOn = (v: typeof current) => issues.flatMap(i => (i.marks ?? []).filter(m => m.kind === v.target && (v.target !== 'page' || m.page === v.page)).map(m => ({ m, i })))
  const shown = current ? marksOn(current) : []
  const countOn = (v: typeof current) => new Set(marksOn(v).map(x => x.i.id)).size
  const pick = (i: Issue) => {
    setFocus(i.id)
    const m = i.marks?.[0]
    if (!m) return
    const v = views.find(x => x.target === m.kind && (m.kind !== 'page' || x.page === m.page))
    if (v) setView(v.id)
  }
  const fonts = [...new Set((f.doc?.fonts ?? []).map(x => x.name))]

  return <article className="fr-card">
    <header className="fr-top">
      <button className="fr-fold" onClick={() => setOpen(v => !v)} aria-expanded={open}><ChevronDown size={18} className={open ? '' : 'shut'} aria-hidden="true" /></button>
      <div className="fr-name"><strong title={f.key}>{f.key}</strong><em>{f.template ? `${f.template.name} · ${(f.template.bytes / 1024 / 1024).toFixed(1)} MB` : 'No template file'}{f.doc?.colorMode ? ` · ${f.doc.colorMode}` : ''}{f.doc?.docPpi ? ` · ${Math.round(f.doc.docPpi)} ppi` : ''}{f.doc?.pageCount ? ` · ${f.doc.pageCount} ${f.doc.pageCount === 1 ? 'page' : 'pages'}` : ''}</em></div>
      <span className={`fr-badge ${fails ? 'bad' : warns ? 'warn' : 'good'}`}>{fails ? `Fix needed · ${fails}` : warns ? `Check ${warns} ${warns === 1 ? 'warning' : 'warnings'}` : 'Ready'}</span>
    </header>
    {open && <>
      <div className="fr-opts">
        <div className="tl-seg" role="group" aria-label="Template type">
          <button className={item.opts.output === 'print' ? 'on' : ''} onClick={() => onOpts({ ...item.opts, output: 'print' })}>Print · CMYK 300</button>
          <button className={item.opts.output === 'screen' ? 'on' : ''} onClick={() => onOpts({ ...item.opts, output: 'screen' })}>Digital · RGB 150</button>
        </div>
        <label className="fr-cat"><span>Category</span><select value={item.opts.category} onChange={e => { const c = e.target.value; onOpts({ category: c, output: PRINT_CATEGORIES.has(c) ? 'print' : SCREEN_CATEGORIES.has(c) ? 'screen' : item.opts.output }) }}>
          <option value="">Not chosen</option>{Object.entries(CATEGORY_NAMES).map(([c, n]) => <option key={c} value={c}>{c} · {n}</option>)}
        </select></label>
        <button className="btn ghost sm" onClick={onRemove}>Remove</button>
      </div>
      <div className="fr-body">
        <div className="fr-viewer">
          {views.length > 1 && <div className="fr-tabs">{views.map(v => { const n = countOn(v); return <button key={v.id} className={v.id === current?.id ? 'on' : ''} onClick={() => setView(v.id)}>{v.label}{n > 0 && <span className="fr-count">{n}</span>}</button> })}</div>}
          {current ? <div className="fr-stage">
            <div className="fr-img" style={{ aspectRatio: `${current.w} / ${current.h}`, width: `min(100%, calc(72vh * ${current.w / current.h}))` }}>
              <img src={current.url} alt={current.label} />
              {shown.map(({ m, i }, k) => <button key={k} className={`fr-mark ${i.level}${focus === i.id ? ' on' : ''}`} title={i.title} onClick={() => setFocus(i.id)}
                style={{ left: `${m.box.x / current.w * 100}%`, top: `${m.box.y / current.h * 100}%`, width: `${Math.max(0.6, m.box.w / current.w * 100)}%`, height: `${Math.max(0.6, m.box.h / current.h * 100)}%` }} />)}
            </div>
          </div> : <p className="adm-hint">No picture to show.</p>}
          {fonts.length > 0 && <div className="fr-fonts"><strong>Fonts in the file</strong><ul>{fonts.map(n => {
            const s = classify(n, lists)
            return <li key={n} className={`fr-font ${s}`}><span>{displayFamily(n)}</span><em>{s === 'adobe' ? 'Adobe Fonts' : s === 'arial' ? 'Arial (allowed)' : s === 'system' ? 'System font' : s === 'variable' ? 'Variable font' : s === 'not-adobe' ? 'Not on Adobe Fonts' : 'Not confirmed'}</em></li>
          })}</ul></div>}
        </div>
        <div className="fr-issues">
          {GROUPS.map(g => {
            const list = issues.filter(i => i.group === g.id)
            const m = manual.filter(x => x.group === g.id)
            if (!list.length && !m.length) return null
            const worst = list.some(i => i.level === 'fail') ? 'fail' : list.some(i => i.level === 'warn') ? 'warn' : 'ok'
            return <section key={g.id} className="fr-group">
              <h3 className={worst}>{worst === 'fail' ? <XCircle size={16} aria-hidden="true" /> : worst === 'warn' ? <AlertTriangle size={16} aria-hidden="true" /> : <CheckCircle2 size={16} aria-hidden="true" />} {g.label}<span>{list.filter(i => i.level !== 'info').length || ''}</span></h3>
              {list.map(i => <div key={i.id} className={`fr-issue ${i.level}${focus === i.id ? ' on' : ''}`} onClick={() => pick(i)} role="button" tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') pick(i) }}>
                {levelIcon(i.level)}
                <div><strong>{i.title}</strong>{i.detail && <p>{i.detail}</p>}
                  {(i.marks?.length ?? 0) > 0 && <em>{i.marks!.length} red {i.marks!.length === 1 ? 'mark' : 'marks'} · click to see</em>}
                  {isSuper && i.approve && <button className="fr-ok" onClick={e => { e.stopPropagation(); onApprove(i.approve!) }}>{i.approve.kind === 'word' ? 'Word is fine, remember it' : 'It is an Adobe Font, remember it'}</button>}
                </div>
              </div>)}
              {m.length > 0 && <ul className="fr-manual">{m.map(x => <li key={x.id}><label className="tl-check"><input type="checkbox" checked={!!item.ticks[x.id]} onChange={e => onTick(x.id, e.target.checked)} /> {x.text}</label></li>)}</ul>}
            </section>
          })}
          <p className="adm-hint">Manual checks done: {ticked} of {manual.length}</p>
        </div>
      </div>
    </>}
  </article>
}

function SettingsPanel({ settings, onSave }: { settings: Settings; onSave: (b: Record<string, unknown>) => Promise<void> }) {
  const [brands, setBrands] = useState(settings.brands.join('\n'))
  const [words, setWords] = useState(settings.words.join('\n'))
  const [busy, setBusy] = useState(false)
  const save = async (b: Record<string, unknown>) => { setBusy(true); await onSave(b); setBusy(false) }
  return <section className="adm-box fr-settings">
    <h2><ShieldCheck size={18} aria-hidden="true" /> File review settings</h2>
    <label className="tl-check"><input type="checkbox" checked={settings.usable} disabled={busy} onChange={e => save({ usable: e.target.checked })} /> Let every signed-in account upload and check files (now: {settings.usable ? 'on' : 'off, only you can use it; others see it view only'})</label>
    <div className="fr-two">
      <label className="tl-row"><span>Brand names to flag (one per line)</span><textarea rows={8} value={brands} onChange={e => setBrands(e.target.value)} /></label>
      <label className="tl-row"><span>Words the spelling check accepts (one per line)</span><textarea rows={8} value={words} onChange={e => setWords(e.target.value)} /></label>
    </div>
    <div className="fr-row"><button className="btn primary sm" disabled={busy} onClick={() => save({ brands: brands.split('\n'), words: words.split('\n') })}>Save lists</button>
      <span className="adm-hint">Fonts you marked: {settings.adobe.length} Adobe, {settings.notAdobe.length} not Adobe. Other fonts are looked up on fonts.adobe.com.</span></div>
  </section>
}

function WhatItChecks() {
  const rows: [Group, string[]][] = [
    ['technical', ['One ZIP with exactly 3 files: the template, Thumbnail.jpg and Preview1.jpg (exact names)', '.psdt, .ait or .indt, under 500 MB', 'Print: CMYK at 300 ppi. Digital: RGB at 150 ppi, in the file and in every placed image', 'No linked images, no nested Smart Objects, nothing outside the artboards', 'No spot or Pantone swatches, swatches in the document’s color mode', 'Page and artboard sizes']],
    ['fonts', ['Adobe Fonts only, looked up on fonts.adobe.com', 'Arial is the one system font allowed', 'Variable fonts are flagged, even from Adobe Fonts']],
    ['preview', ['Thumbnail.jpg: 2048 x 1424 px, RGB, 72 ppi or more', 'Preview1.jpg: 2048 px wide, 1536 to 6144 px high, RGB, 72 ppi or more', 'Text on the pictures read and checked']],
    ['iptext', ['Spelling (lorem ipsum is skipped)', 'Brand and platform names in text, layer names and file names', 'Real years (Adobe asks for 20XX)']],
    ['ipasset', ['Logos of real brands, found by AI on the preview and pages']],
    ['similar', ['Templates that look almost the same as others in the batch or earlier reviews']],
    ['metadata', ['The metadata CSV: file name, title, 5 to 49 keywords, category, color space, size, pages, disclaimer']],
  ]
  return <section className="adm-box fr-what">
    <h2><ShieldCheck size={18} aria-hidden="true" /> What File review checks</h2>
    <div className="fr-what-grid">{rows.map(([g, list]) => <div key={g}><strong>{GROUPS.find(x => x.id === g)?.label}</strong><ul>{list.map(t => <li key={t}>{t}</li>)}</ul></div>)}</div>
    <p className="adm-hint">Based on Adobe Stock’s rules for design template contributors. Some things can only be judged by a person, so each template also gets a checklist.</p>
  </section>
}

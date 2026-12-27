'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ToolHead } from '@/components/DropBox'
import { CircleHelp } from '@/components/icons/CircleHelp'
import { AlertTriangle } from '@/components/icons/AlertTriangle'
import { CheckCircle2 } from '@/components/icons/CheckCircle2'
import { ChevronDown } from '@/components/icons/ChevronDown'
import { Download } from '@/components/icons/Download'
import { FolderOpen } from '@/components/icons/FolderOpen'
import { History } from '@/components/icons/History'
import { Info } from '@/components/icons/Info'
import { Loader2 } from 'lucide-react'
import { Lock } from '@/components/icons/Lock'
import { Settings2 } from '@/components/icons/Settings2'
import { ShieldCheck } from '@/components/icons/ShieldCheck'
import { Trash2 } from '@/components/icons/Trash2'
import { UploadCloud } from '@/components/icons/UploadCloud'
import { Wand2 } from '@/components/icons/Wand2'
import { X } from '@/components/icons/X'
import { XCircle } from '@/components/icons/XCircle'
import type { Issue, Mark, Options, TemplateFacts } from '@/lib/file-review/types'
import { GROUPS, MANUAL, CATEGORY_NAMES, PRINT_CATEGORIES, SCREEN_CATEGORIES, type Group } from '@/lib/file-review/rules'
import { BRAND_GROUPS, brandCsv, brandList } from '@/lib/file-review/brands'
import { makeBrandMatcher } from '@/lib/file-review/text'
import { evaluate, csvFileIssues, parseCsv, rowIssues, type CsvRow } from '@/lib/file-review/evaluate'
import { classify, displayFamily, key as fontKey } from '@/lib/file-review/fonts'
import { howTo } from '@/lib/file-review/howto'
import { autoFix, fixPlan, makeZip, partsOf, zipName, type FitMode, type Parts } from '@/lib/file-review/autofix'
import { compare, dropLocal, keepLocal, nameOf, readLocal, type Change, type Report } from '@/lib/file-review/history'
import '../tools/tools.css'
import './file-review.css'

type Settings = { usable: boolean; brands: string[]; brandsOff: string[]; words: string[]; adobe: string[]; notAdobe: string[]; members?: string[] }
type Access = { canUse: boolean; isSuper: boolean; signedIn: boolean; me?: number; settings: Partial<Settings> }
type Item = { id: string; facts: TemplateFacts | null; status: 'waiting' | 'working' | 'done' | 'error'; step: string; opts: Options; ticks: Record<string, boolean>; error?: string; run?: string; note?: string }
type Queued = { id: string; key: string; make: () => Promise<import('@/lib/file-review/read').Source> }

// Preview deployments only (they sit behind Vercel's own sign-in): ?test opens the checks without the site's sign-in,
// running everything in the browser and nothing on the server (no font lookup, AI or saved fingerprints).
const testMode = () => process.env.NEXT_PUBLIC_VERCEL_ENV === 'preview' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('test')
const lookedUp = { adobe: new Set<string>(), notAdobe: new Set<string>() }
const runId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join('')
const whenText = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso))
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
const TEMPLATE = /\.(psdt|ait|indt|psd|ai|indd|svg)$/i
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
  const parts = useRef(new Map<string, Parts>()) // the files themselves, only while this page is open
  const [reports, setReports] = useState<Report[]>([])
  const pickZip = useRef<HTMLInputElement>(null)
  const pickFolder = useRef<HTMLInputElement>(null)

  const loadAccess = useCallback(async () => {
    if (testMode()) {
      setAccess({ canUse: true, isSuper: false, signedIn: false, settings: {} })
      setSettings({ usable: false, brands: [], brandsOff: [], words: [], adobe: [], notAdobe: [] })
      return
    }
    const a = await fetch('/api/file-review/settings').then(r => r.json()).catch(() => null) as Access | null
    setAccess(a ?? { canUse: false, isSuper: false, signedIn: false, settings: {} })
    if (a?.canUse) setSettings(a.settings as Settings)
  }, [])
  useEffect(() => { loadAccess() }, [loadAccess])
  useEffect(() => {
    if (!access?.canUse) return
    import('@/lib/file-review/text').then(m => m.loadSpeller()).then(setSpeller)
    if (testMode()) return
    fetch('/api/file-review/hashes').then(r => r.json()).then(d => setPast(d.hashes ?? [])).catch(() => {})
    fetch('/api/file-review/reports').then(r => r.json()).then(d => setReports(d.reports ?? [])).catch(() => {})
    // The checks that were on the page before a refresh.
    void readLocal(access.me ?? 0).then(list => { if (list.length) setItems(now => [...list.filter(l => !now.some(n => n.id === l.id)).map(l => { kept.current.set(l.id, `${l.run}|${JSON.stringify([l.opts, l.ticks])}`); return { id: l.id, run: l.run, facts: l.facts, opts: l.opts, ticks: l.ticks, status: 'done' as const, step: '' } }), ...now]) })
  }, [access?.canUse, access?.me])

  const kept = useRef(new Map<string, string>())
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
        parts.current.set(q.id, partsOf(src, facts))
        // Fonts not decided yet: look them up on fonts.adobe.com.
        const names = (facts.doc?.fonts ?? []).map(f => f.name).filter(n => classify(n, { adobe: [...lookedUp.adobe], notAdobe: [...lookedUp.notAdobe] }) === 'unknown')
        if (names.length && !testMode()) {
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
        let aiNote = testMode() ? 'test mode on a preview' : ''
        for (const img of aiNote ? [] : [facts.preview, facts.thumb]) {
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
          // Pages with their hidden layers switched on, so logos in hidden layers are found too.
          for (const p of facts.doc.pages.slice(0, 6)) {
            const url = p.urlAll ?? p.url
            if (!url) continue
            const bmp = await bitmapFrom(await fetch(url).then(r => r.blob()))
            if (!bmp) continue
            const r = await ask(bmp); bmp.close()
            if (r.unavailable) { aiNote = r.unavailable; break }
            facts.doc.logos.push(...(r.logos ?? []).map(l => ({ page: p.index, name: l.name, box: { x: l.box.x * p.width, y: l.box.y * p.height, w: l.box.w * p.width, h: l.box.h * p.height } })))
          }
          // Images that can't be seen on the page (hidden, off the artboard): each looked at on its own.
          for (const o of aiNote ? [] : (facts.doc.objectImages ?? []).slice(0, 6)) {
            const bmp = await bitmapFrom(await fetch(o.url).then(r => r.blob()))
            if (!bmp) continue
            const r = await ask(bmp); bmp.close()
            if (r.unavailable) { aiNote = r.unavailable; break }
            for (const l of r.logos ?? []) if (o.box) facts.doc.logos.push({ page: o.page, name: l.name, box: o.box, source: o.why === 'hidden' ? `${o.name}, which is in a hidden layer` : `${o.name}, which sits outside the artboard` })
          }
        }
        if (aiNote && facts.doc) facts.doc.note = [facts.doc.note, `Logo check skipped: ${aiNote}`].filter(Boolean).join(' ')
        // Print or digital: from the file's color mode first.
        const output: Options['output'] = facts.doc?.colorMode === 'CMYK' ? 'print' : facts.doc?.colorMode === 'RGB' ? 'screen' : 'screen'
        setItems(list => list.map(i => i.id === q.id ? { ...i, facts, status: 'done', run: runId(), step: '', opts: { ...i.opts, output } } : i))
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
      } else if (/\.svg$/i.test(f.name)) {
        // A single SVG: checked on its own as the design.
        add.push({ id: uid(), key: f.name, make: async () => ({ key: f.name, kind: 'folder', files: [{ path: f.name, blob: f }] }) })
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
  const matcher = useMemo(() => makeBrandMatcher(brandList(settings?.brands ?? [], settings?.brandsOff ?? [])), [settings])
  const results = useMemo(() => {
    const done = items.filter(i => i.facts)
    const batch = done.map(i => ({ key: i.facts!.key, hash: i.facts!.thumb?.hash ?? i.facts!.preview?.hash ?? '' })).filter(x => x.hash)
    const others = [...batch, ...past.filter(p => !batch.some(b => b.key === p.key))]
    return new Map(done.map(i => {
      const f = i.facts!
      const cfg = { brands: matcher, allowWords: new Set(settings?.words ?? []), fonts: lists, speller, others }
      let issues = evaluate(f, i.opts, cfg)
      if (csv) {
        const zipName = f.kind === 'zip' ? f.key : `${f.key}.zip`
        const row = csv.rows.find(r => (Object.entries(r).find(([k]) => k.toLowerCase() === 'filename')?.[1] ?? '') === zipName)
          ?? csv.rows.find(r => (Object.entries(r).find(([k]) => k.toLowerCase() === 'filename')?.[1] ?? '').toLowerCase().replace(/\.zip$/, '') === zipName.toLowerCase().replace(/\.zip$/, ''))
        issues = [...issues, ...rowIssues(row ?? null, f, i.opts, csv.rows)]
      }
      return [i.id, issues]
    }))
  }, [items, settings, lists, speller, past, csv, matcher])

  // Save thumbnail fingerprints of finished reviews, so later batches can be compared with them.
  const sent = useRef(new Map<string, string>())
  const saved = useRef(new Set<string>())
  useEffect(() => {
    const fresh = items.filter(i => i.facts && !saved.current.has(i.id)).map(i => ({ id: i.id, key: i.facts!.key, hash: i.facts!.thumb?.hash ?? i.facts!.preview?.hash ?? '' })).filter(x => x.hash)
    if (!fresh.length || testMode()) return
    fresh.forEach(f => saved.current.add(f.id))
    fetch('/api/file-review/hashes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items: fresh.map(({ key, hash }) => ({ key, hash })) }) }).catch(() => {})
  }, [items])

  // Every finished check is kept: whole in this browser, its list of problems in the account.
  const thumbs = useRef(new Map<string, string>())
  useEffect(() => {
    if (!access?.canUse || !settings || testMode()) return
    const t = setTimeout(() => {
      for (const i of items) {
        if (!i.facts || !i.run) continue
        const mark = `${i.run}|${JSON.stringify([i.opts, i.ticks])}`
        if (kept.current.get(i.id) !== mark) { kept.current.set(i.id, mark); void keepLocal({ id: i.id, run: i.run, user: access.me ?? 0, facts: i.facts, opts: i.opts, ticks: i.ticks }) }
        const f = i.facts, run = i.run, issues = (results.get(i.id) ?? []).filter(x => x.level !== 'info').map(({ id, group, level, title, detail }) => ({ id, group, level, title, detail }))
        const sig = JSON.stringify([i.opts.output, issues.map(x => x.id)])
        if (sent.current.get(run) === sig) continue
        sent.current.set(run, sig)
        void (async () => {
          const url = f.thumb?.url || f.preview?.url || f.doc?.pages[0]?.url
          const thumb = thumbs.current.get(run) ?? (url ? await tiny(url) : '')
          thumbs.current.set(run, thumb)
          const fails = issues.filter(x => x.level === 'fail').length
          const r: Report = { run, name: f.key.replace(/\.zip$/i, ''), ext: f.template?.ext ?? '', output: i.opts.output, fails, warns: issues.length - fails, issues, thumb, at: new Date().toISOString() }
          const ok = await fetch('/api/file-review/reports', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(r) }).then(x => x.ok).catch(() => false)
          if (!ok) { sent.current.delete(run); return }
          setReports(l => { const old = l.find(x => x.run === run); return [old ? { ...r, at: old.at } : r, ...l.filter(x => x.run !== run)].sort((a, b) => a.at < b.at ? 1 : -1) })
        })()
      }
    }, 1200)
    return () => clearTimeout(t)
  }, [items, results, access, settings])
  const forget = async (name: string) => {
    setReports(l => l.filter(r => nameOf(r.name) !== nameOf(name)))
    await fetch('/api/file-review/reports', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) }).catch(() => {})
  }
  // The check of the same template before this one.
  const before = (i: Item) => { const mine = reports.find(r => r.run === i.run), at = mine?.at ?? '9'; return i.facts ? reports.find(r => r.run !== i.run && r.at < at && nameOf(r.name) === nameOf(i.facts!.key)) ?? null : null }

  // The site's own fixes: the two JPGs and the package. Everything happens in this browser.
  const fix = async (i: Item, mode: FitMode) => {
    const p = parts.current.get(i.id)
    if (!i.facts || !p) return
    const plan = fixPlan(i.facts)
    update(i.id, { note: 'Working…' })
    try {
      const r = plan.items.length ? await autoFix(i.facts, p, mode) : { facts: i.facts, parts: p }
      parts.current.set(i.id, r.parts)
      if (plan.canZip) {
        const url = URL.createObjectURL(await makeZip(r.facts, r.parts))
        const a = document.createElement('a'); a.href = url; a.download = zipName(r.facts); a.click()
        setTimeout(() => URL.revokeObjectURL(url), 60_000)
      }
      // A new run, so the strip on the card can say what is gone.
      update(i.id, { facts: r.facts, run: plan.items.length ? runId() : i.run, note: plan.canZip ? `${zipName(r.facts)} is saved in your Downloads.` : 'Fixed here. The ZIP can be made once the package has its 3 files.' })
    } catch (e) { update(i.id, { note: e instanceof Error ? e.message : 'That could not be fixed here.' }) }
  }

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
    for (const i of items) void dropLocal(i.id)
    parts.current.clear(); queue.current = []; setItems([]); setCsv(null)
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
      <ToolHead title="File Review" />

      {access?.isSuper && showSettings && settings && <SettingsPanel settings={settings} onSave={putSettings} />}

      {access && !access.canUse && <div className="fr-locked">
        <Lock size={22} aria-hidden="true" />
        <strong>{access.signedIn ? 'File review is closed for now' : 'Sign in to check your files'}</strong>
        {!access.signedIn && <Link className="btn primary sm" href="/login?next=%2Ffile-review">Sign in</Link>}
      </div>}

      {access?.canUse && <>
        <section className="tu-box"><div className={`tu-drop${dragging ? ' over' : ''}${items.length ? ' small' : ''}`} onDragOver={e => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
          <span className="tu-icon"><UploadCloud aria-hidden="true" /></span>
          <strong>{items.length ? 'Drop more' : 'Drop your templates'}</strong>
          <div className="fr-pick">
            <button className={`btn primary${items.length ? ' sm' : ''}`} onClick={() => pickZip.current?.click()}><UploadCloud size={16} aria-hidden="true" /> Choose ZIPs</button>
            <button className={`btn ghost${items.length ? ' sm' : ''}`} onClick={() => pickFolder.current?.click()}><FolderOpen size={16} aria-hidden="true" /> Choose folder</button>
          </div>
          {!items.length && <small>AIT, INDT, SVG</small>}
          <input ref={pickZip} type="file" multiple accept=".zip,.csv,.pdf,.svg" hidden onChange={e => { take(Array.from(e.target.files ?? []), []); e.target.value = '' }} />
          <input ref={pickFolder} type="file" hidden {...{ webkitdirectory: '', directory: '' }} onChange={e => { onFolderPick(e.target.files); e.target.value = '' }} />
        </div>
        {access.isSuper && <div className="tu-foot"><button className="btn ghost sm" aria-expanded={showSettings} onClick={() => setShowSettings(v => !v)}><Settings2 size={15} aria-hidden="true" /> Settings</button></div>}
        </section>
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
          onOpts={opts => update(i.id, { opts })} onTick={(id, v) => update(i.id, { ticks: { ...i.ticks, [id]: v } })} onApprove={approve} onRemove={() => { void dropLocal(i.id); parts.current.delete(i.id); setItems(l => l.filter(x => x.id !== i.id)) }} onRefresh={() => bump(n => n + 1)}
          before={before(i)} hasFiles={parts.current.has(i.id)} onFix={mode => void fix(i, mode)} />)}
        <Earlier reports={reports} shown={items.map(i => nameOf(i.facts?.key ?? ''))} onForget={forget} />
      </>}

      <WhatItChecks />
    </div>
  </main>
}

// A tiny copy of a picture for the list of earlier checks.
async function tiny(url: string): Promise<string> {
  try {
    const b = await createImageBitmap(await fetch(url).then(r => r.blob())), c = document.createElement('canvas')
    c.width = 200; c.height = 139
    const k = Math.max(c.width / b.width, c.height / b.height), x = c.getContext('2d')!
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height)
    x.drawImage(b, (c.width - b.width * k) / 2, b.height * k > c.height * 1.5 ? 0 : (c.height - b.height * k) / 2, b.width * k, b.height * k)
    b.close()
    return c.toDataURL('image/jpeg', 0.6)
  } catch { return '' }
}

// How to fix one problem, in Bangla.
function Steps({ list }: { list: string[] }) {
  return <ol className="fr-steps" lang="bn">{list.map((s, n) => <li key={n}>{s}</li>)}</ol>
}

function Since({ change, at }: { change: Change; at: string }) {
  const [open, setOpen] = useState(false)
  const n = change.fixed.length
  return <div className="fr-since">
    <History size={16} aria-hidden="true" /> <span>Since {whenText(at)}</span>
    <strong className="fr-good">{n} fixed</strong><strong>{change.left} left</strong>{change.added > 0 && <strong className="fr-bad">{change.added} new</strong>}
    {n > 0 && <button className="btn ghost sm" aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? 'Hide' : 'Show'} fixed</button>}
    {open && <ul>{change.fixed.map((i, k) => <li key={k}><CheckCircle2 size={14} aria-hidden="true" /> {i.title}</li>)}</ul>}
  </div>
}

// Checks of templates that are not on the page now, newest first, one line per template.
function Earlier({ reports, shown, onForget }: { reports: Report[]; shown: string[]; onForget: (name: string) => void }) {
  const [open, setOpen] = useState('')
  const [all, setAll] = useState(false)
  const list = reports.filter((r, i) => !shown.includes(nameOf(r.name)) && reports.findIndex(x => nameOf(x.name) === nameOf(r.name)) === i)
  if (!list.length) return null
  return <section className="fr-earlier">
    <h2>Earlier checks</h2>
    <ul>{(all ? list : list.slice(0, 8)).map(r => <li key={r.run}>
      <div className="fr-er">
        <button className="fr-eo" aria-expanded={open === r.run} onClick={() => setOpen(o => o === r.run ? '' : r.run)}>
          {r.thumb ? <img src={r.thumb} alt="" /> : <span className="fr-noimg" />}
          <span className="fr-name"><strong>{r.name}</strong><em>{whenText(r.at)}</em></span>
          {r.fails + r.warns === 0 ? <span className="fr-pill good"><CheckCircle2 size={14} aria-hidden="true" /> Ready</span> : <><span className={`fr-pill bad${r.fails ? '' : ' zero'}`}>{r.fails} {r.fails === 1 ? 'error' : 'errors'}</span><span className={`fr-pill warn${r.warns ? '' : ' zero'}`}>{r.warns} {r.warns === 1 ? 'warning' : 'warnings'}</span></>}
          <ChevronDown size={18} className={open === r.run ? 'fr-up' : ''} aria-hidden="true" />
        </button>
        <button className="fr-del" aria-label={`Delete the check of ${r.name}`} onClick={() => onForget(r.name)}><X size={16} /></button>
      </div>
      {open === r.run && r.issues.length > 0 && <ol className="fr-list fr-elist">{[...r.issues].sort((a, b) => Number(a.level === 'warn') - Number(b.level === 'warn')).map((i, n) => <li key={n} className={i.level}><span className="fr-n">{n + 1}</span><div className="fr-li"><strong>{i.title}</strong>{i.detail && <p>{i.detail}</p>}<Steps list={howTo(i, r.ext, r.output).filter(t => !/^(নম্বরে|লাল)/.test(t))} /></div></li>)}</ol>}
    </li>)}</ul>
    {list.length > 8 && <button className="btn ghost sm" onClick={() => setAll(v => !v)}>{all ? 'Show less' : `Show all ${list.length}`}</button>}
  </section>
}

function TemplateCard({ item, issues, isSuper, lists, onOpts, onTick, onApprove, onRemove, before, hasFiles, onFix }: {
  item: Item; issues: Issue[]; isSuper: boolean; lists: { adobe: string[]; notAdobe: string[] }
  onOpts: (o: Options) => void; onTick: (id: string, v: boolean) => void; onApprove: (a: NonNullable<Issue['approve']>) => void; onRemove: () => void; onRefresh: () => void
  before: Report | null; hasFiles: boolean; onFix: (mode: FitMode) => void
}) {
  const f = item.facts
  const [view, setView] = useState<string>('')
  const [showHidden, setShowHidden] = useState(true)
  const [focus, setFocus] = useState<string | null>(null)
  const [open, setOpen] = useState(true)
  const [filter, setFilter] = useState<'all' | 'fail' | 'warn'>('all')
  const listRef = useRef<HTMLOListElement>(null)
  const [steps, setSteps] = useState<Set<string>>(new Set())
  const [fit, setFit] = useState<FitMode>('fit')
  if (!f) return <article className="fr-card"><header className="fr-top">
    <div className="fr-name"><strong>{item.status === 'error' ? 'Could not be read' : 'Reading…'}</strong><em>{item.error ?? item.step}</em></div>
    {item.status === 'error' ? <button className="btn ghost sm" onClick={onRemove}>Remove</button> : <Loader2 className="spin" size={18} aria-hidden="true" />}
  </header></article>

  // Numbered issues: errors first, then warnings. Notes (info) are listed apart without numbers.
  const real = [...issues.filter(i => i.level === 'fail'), ...issues.filter(i => i.level === 'warn')]
  const notes = issues.filter(i => i.level === 'info')
  const num = new Map(real.map((i, k) => [i.id, k + 1]))
  const fails = real.filter(i => i.level === 'fail').length, warns = real.length - fails
  const ext = (f.template?.ext ?? '') as 'psdt' | 'ait' | 'indt'
  const manual = MANUAL.filter(m => !m.apps || m.apps.includes(ext))
  const ticked = manual.filter(m => item.ticks[m.id]).length

  const plan = fixPlan(f), working = item.note === 'Working…'
  const change = before ? compare(before.issues, issues, f) : null
  const toggle = (id: string) => setSteps(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  type View = { id: string; label: string; url: string; urlAll?: string; w: number; h: number; target: Mark['kind']; page?: number }
  const views: View[] = []
  for (const p of f.doc?.pages ?? []) if (p.url) views.push({ id: `p${p.index}`, label: f.doc!.pages.length > 1 ? p.label : 'Design', url: p.url, urlAll: p.urlAll, w: p.width, h: p.height, target: 'page', page: p.index })
  if (f.preview) views.push({ id: 'preview', label: 'Preview1.jpg', url: f.preview.url, w: f.preview.width, h: f.preview.height, target: 'preview' })
  if (f.thumb) views.push({ id: 'thumb', label: 'Thumbnail.jpg', url: f.thumb.url, w: f.thumb.width, h: f.thumb.height, target: 'thumb' })
  const on = (v: View, m: Mark) => m.kind === v.target && (v.target !== 'page' || m.page === v.page)
  const marksOn = (v: View) => real.flatMap(i => (i.marks ?? []).filter(m => on(v, m)).map(m => ({ m, i, n: num.get(i.id)! })))
  const current = views.find(v => v.id === view) ?? views[0]
  const shown = current ? marksOn(current) : []
  const boxes = shown.filter(x => !x.m.whole), wholes = [...new Map(shown.filter(x => x.m.whole).map(x => [x.i.id, x])).values()]
  const countOn = (v: View) => new Set(marksOn(v).map(x => x.i.id)).size
  const where = (i: Issue) => {
    const ms = i.marks ?? []
    if (!ms.length) return 'Whole file'
    const v = views.find(x => on(x, ms[0]))
    return v ? (ms[0].whole ? `${v.label} (whole)` : `${v.label}${ms.length > 1 ? ` · ${ms.length} places` : ''}`) : 'Whole file'
  }
  const pick = (i: Issue, scroll = false) => {
    setFocus(i.id)
    const m = i.marks?.[0]
    const v = m && views.find(x => on(x, m))
    if (v) setView(v.id)
    if (scroll) listRef.current?.querySelector(`[data-id="${CSS.escape(i.id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  const listed = real.filter(i => filter === 'all' || i.level === filter)
  const fonts = [...new Set((f.doc?.fonts ?? []).map(x => x.name))]
  const groupLabel = (g: string) => GROUPS.find(x => x.id === g)?.label ?? g

  return <article className="fr-card">
    <header className="fr-top">
      <button className="fr-fold" onClick={() => setOpen(v => !v)} aria-expanded={open} aria-label={open ? 'Fold' : 'Open'}><ChevronDown size={18} className={open ? '' : 'shut'} aria-hidden="true" /></button>
      <div className="fr-name"><strong title={f.key}>{f.key}</strong><em>{f.template ? `${f.template.name} · ${(f.template.bytes / 1024 / 1024).toFixed(1)} MB` : 'No template file'}{f.doc?.colorMode ? ` · ${f.doc.colorMode}` : ''}{f.doc?.docPpi ? ` · ${Math.round(f.doc.docPpi)} ppi` : ''}{f.doc?.pageCount ? ` · ${f.doc.pageCount} ${f.doc.pageCount === 1 ? 'page' : 'pages'}` : ''}</em></div>
      <div className="fr-tally">
        <span className={`fr-pill bad${fails ? '' : ' zero'}`}><XCircle size={14} aria-hidden="true" /> {fails} {fails === 1 ? 'error' : 'errors'}</span>
        <span className={`fr-pill warn${warns ? '' : ' zero'}`}><AlertTriangle size={14} aria-hidden="true" /> {warns} {warns === 1 ? 'warning' : 'warnings'}</span>
        {!real.length && <span className="fr-pill good"><CheckCircle2 size={14} aria-hidden="true" /> Ready</span>}
      </div>
    </header>
    {open && <>
      {f.notice && <div className="fr-notice"><Info size={16} aria-hidden="true" /> {f.notice}</div>}
      <div className="fr-opts">
        <div className="tl-seg" role="group" aria-label="Template type">
          <button className={item.opts.output === 'print' ? 'on' : ''} onClick={() => onOpts({ ...item.opts, output: 'print' })}>Print · CMYK 300 ppi</button>
          <button className={item.opts.output === 'screen' ? 'on' : ''} onClick={() => onOpts({ ...item.opts, output: 'screen' })}>Digital · RGB 150 ppi</button>
        </div>
        <label className="fr-cat"><span>Category</span><select value={item.opts.category} onChange={e => { const c = e.target.value; onOpts({ category: c, output: PRINT_CATEGORIES.has(c) ? 'print' : SCREEN_CATEGORIES.has(c) ? 'screen' : item.opts.output }) }}>
          <option value="">Not chosen</option>{Object.entries(CATEGORY_NAMES).map(([c, n]) => <option key={c} value={c}>{c} · {n}</option>)}
        </select></label>
        <button className="btn ghost sm" onClick={onRemove}>Remove</button>
      </div>
      {change && <Since change={change} at={before!.at} />}
      {(plan.items.length > 0 || plan.canZip) && !f.svgOnly && <div className="fr-fix">
        <Wand2 size={20} aria-hidden="true" />
        <div><strong>{plan.items.length ? 'The site can fix this for you' : fails ? 'The 3 files are right. The design still needs work.' : 'No errors found'}</strong>
          {plan.items.length > 0 && <ul>{plan.items.map(t => <li key={t}>{t}</li>)}</ul>}
          {plan.small.length > 0 && <p>{plan.small.join(' and ')} {plan.small.length > 1 ? 'are' : 'is'} small and may look soft. A new export is better.</p>}
          {!hasFiles && <p>Drop the template again to {plan.items.length ? 'fix it' : 'make the ZIP'}. After a refresh the site no longer has your files.</p>}
          {item.note && !working && <p className="fr-good" role="status">{item.note}</p>}
        </div>
        {hasFiles && <div className="fr-fix-go">
          {plan.shape && <div className="tl-seg" role="group" aria-label="Picture of another shape"><button className={fit === 'fit' ? 'on' : ''} onClick={() => setFit('fit')}>Whole picture</button><button className={fit === 'crop' ? 'on' : ''} onClick={() => setFit('crop')}>Cut to fill</button></div>}
          <button className="btn primary" disabled={working} onClick={() => { onFix(fit); if (plan.items.some(t => t.startsWith('Thumb'))) setView('thumb'); else if (plan.items.some(t => t.startsWith('Prev'))) setView('preview') }}>{working ? <Loader2 className="spin" size={16} aria-hidden="true" /> : <Download size={16} aria-hidden="true" />} {plan.items.length ? plan.canZip ? 'Fix and download ZIP' : 'Fix' : 'Download ZIP'}</button>
        </div>}
      </div>}
      <div className="fr-body">
        <div className="fr-viewer">
          {views.length > 0 && <div className="fr-tabs">{views.map(v => { const n = countOn(v); return <button key={v.id} className={v.id === current?.id ? 'on' : ''} onClick={() => setView(v.id)}>{v.label}{n > 0 && <span className="fr-count">{n}</span>}</button> })}</div>}
          {current ? <div className="fr-stage">
            <div className="fr-img" style={{ aspectRatio: `${current.w} / ${current.h}`, width: `min(100%, calc(70vh * ${current.w / current.h}))` }}>
              <img src={showHidden && current.urlAll ? current.urlAll : current.url} alt={current.label} />
              {wholes.length > 0 && <div className={`fr-whole ${wholes.some(x => x.i.level === 'fail') ? 'fail' : 'warn'}`}>
                <div className="fr-whole-tags">{wholes.map(({ i, n }) => <button key={i.id} className={`fr-tag ${i.level}${focus === i.id ? ' on' : ''}`} title={i.title} onClick={() => pick(i, true)}>{n}</button>)}</div>
              </div>}
              {boxes.map(({ m, i, n }, k) => <button key={k} className={`fr-mark ${i.level}${focus === i.id ? ' on' : ''}${focus && focus !== i.id ? ' dim' : ''}${m.box.y / current.h < 0.04 ? ' in' : ''}`} title={`${n}. ${i.title}`} onClick={() => pick(i, true)}
                style={{ left: `${m.box.x / current.w * 100}%`, top: `${m.box.y / current.h * 100}%`, width: `${Math.max(1.2, m.box.w / current.w * 100)}%`, height: `${Math.max(1.2, m.box.h / current.h * 100)}%` }}><span className="fr-num">{n}</span></button>)}
            </div>
          </div> : <div className="fr-empty">{f.notice ?? `No picture to show. ${f.doc?.note ?? ''}`}</div>}
          {current?.urlAll && <div className="fr-row"><button className="btn ghost sm" onClick={() => setShowHidden(v => !v)}>{showHidden ? 'Hide the hidden layers' : 'Show the hidden layers'}</button><span className="adm-hint">{showHidden ? 'Showing every layer, hidden ones too.' : 'Showing the design as it is saved.'}</span></div>}
          {fonts.length > 0 && <div className="fr-fonts"><span>Fonts</span>{fonts.map(n => {
            const s = classify(n, lists)
            return <em key={n} className={`fr-chip ${s}`} title={s === 'adobe' ? 'Adobe Fonts' : s === 'arial' ? 'Arial (allowed)' : s === 'system' ? 'System font' : s === 'variable' ? 'Variable font' : s === 'not-adobe' ? 'Not on Adobe Fonts' : 'Not confirmed'}>{s === 'adobe' || s === 'arial' ? <CheckCircle2 size={12} aria-hidden="true" /> : s === 'unknown' ? <AlertTriangle size={12} aria-hidden="true" /> : <XCircle size={12} aria-hidden="true" />}{displayFamily(n)}</em>
          })}</div>}
        </div>

        <div className="fr-side">
          <div className="fr-side-head">
            <strong>{real.length ? `${real.length} ${real.length === 1 ? 'issue' : 'issues'} to fix` : 'No issues found'}</strong>
            {real.length > 0 && <div className="fr-filter">{(['all', 'fail', 'warn'] as const).map(k => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{k === 'all' ? 'All' : k === 'fail' ? `Errors ${fails}` : `Warnings ${warns}`}</button>)}</div>}
          </div>
          {real.length > 0 ? <ol className="fr-list" ref={listRef}>{listed.map(i => <li key={i.id} data-id={i.id} className={`${i.level}${focus === i.id ? ' on' : ''}`} onClick={() => pick(i)} role="button" tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') pick(i) }}>
            <span className="fr-n">{num.get(i.id)}</span>
            <div className="fr-li">
              <strong>{i.title}</strong>
              {i.detail && <p>{i.detail}</p>}
              <div className="fr-meta"><span>{groupLabel(i.group)}</span><span>{where(i)}</span></div>
              {(() => { const l = howTo(i, ext, item.opts.output); return l.length > 0 && <><button className="fr-how-btn" lang="bn" aria-expanded={steps.has(i.id)} onClick={e => { e.stopPropagation(); toggle(i.id) }}>কীভাবে ঠিক করবেন <ChevronDown size={15} className={steps.has(i.id) ? 'fr-up' : ''} aria-hidden="true" /></button>{steps.has(i.id) && <Steps list={l} />}</> })()}
              {isSuper && i.approve && <button className="fr-ok" onClick={e => { e.stopPropagation(); onApprove(i.approve!) }}>{i.approve.kind === 'word' ? 'Word is fine, remember it' : 'It is an Adobe Font, remember it'}</button>}
            </div>
          </li>)}</ol> : <div className="fr-allgood"><CheckCircle2 size={22} aria-hidden="true" /><p>The automatic checks found nothing. Go through the checklist below before you upload.</p></div>}
          {notes.length > 0 && <div className="fr-notes"><strong><Info size={14} aria-hidden="true" /> Notes</strong>{notes.map(i => <p key={i.id}>{i.title}{i.detail ? `: ${i.detail}` : ''}</p>)}</div>}
          <details className="fr-check">
            <summary>Manual checklist <span>{ticked} of {manual.length} done</span></summary>
            <ul>{manual.map(x => <li key={x.id}><label className="tl-check"><input type="checkbox" checked={!!item.ticks[x.id]} onChange={e => onTick(x.id, e.target.checked)} /> {x.text}</label></li>)}</ul>
          </details>
        </div>
      </div>
    </>}
  </article>
}

function SettingsPanel({ settings, onSave }: { settings: Settings; onSave: (b: Record<string, unknown>) => Promise<void> }) {
  const [brands, setBrands] = useState(settings.brands.join('\n'))
  const [off, setOff] = useState(settings.brandsOff.join('\n'))
  const [words, setWords] = useState(settings.words.join('\n'))
  const [members, setMembers] = useState((settings.members ?? []).join(', '))
  const [busy, setBusy] = useState(false)
  const save = async (b: Record<string, unknown>) => { setBusy(true); await onSave(b); setBusy(false) }
  const list = brandList(settings.brands, settings.brandsOff)
  const download = () => {
    const url = URL.createObjectURL(new Blob([brandCsv(list)], { type: 'text/csv' }))
    const a = document.createElement('a'); a.href = url; a.download = 'file-review-ip-brands.csv'; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  return <section className="adm-box fr-settings">
    <h2><ShieldCheck size={18} aria-hidden="true" /> File review settings</h2>
    <label className="tl-check"><input type="checkbox" checked={settings.usable} disabled={busy} onChange={e => save({ usable: e.target.checked })} /> Let every signed-in account upload and check files (now: {settings.usable ? 'on' : 'off, only you and the team members below can use it; others see it view only'})</label>
    <div className="fr-row"><label className="tl-row" style={{ flex: 1 }}><span>Team members who can use it while it is closed (names as in Team hours, comma separated)</span><input value={members} onChange={e => setMembers(e.target.value)} placeholder="Sumon Rahman" /></label><button className="btn ghost sm" disabled={busy} onClick={() => save({ members: members.split(',') })}>Save members</button></div>
    <div className="fr-row"><span className="adm-hint">IP brand list: {list.length} names in {new Set(list.map(b => b.category)).size} categories.</span><button className="btn ghost sm" onClick={download}><Download size={14} aria-hidden="true" /> Download the list</button></div>
    <div className="fr-two">
      <label className="tl-row"><span>Brand names to add (one per line, &quot;Name&quot; or &quot;Name, category&quot;; start with * for a name that is also an everyday word)</span><textarea rows={6} value={brands} onChange={e => setBrands(e.target.value)} /></label>
      <label className="tl-row"><span>Built-in names to turn off (one per line)</span><textarea rows={6} value={off} onChange={e => setOff(e.target.value)} /></label>
    </div>
    <label className="tl-row"><span>Words the spelling check accepts (one per line)</span><textarea rows={5} value={words} onChange={e => setWords(e.target.value)} /></label>
    <div className="fr-row"><button className="btn primary sm" disabled={busy} onClick={() => save({ brands: brands.split('\n'), brandsOff: off.split('\n'), words: words.split('\n') })}>Save lists</button>
      <span className="adm-hint">Fonts you marked: {settings.adobe.length} Adobe, {settings.notAdobe.length} not Adobe. Other fonts are looked up on fonts.adobe.com.</span></div>
  </section>
}

function WhatItChecks() {
  const rows: [Group, string[]][] = [
    ['technical', ['One ZIP with exactly 3 files: the template, Thumbnail.jpg and Preview1.jpg (exact names)', 'Main file: .ait or .indt, under 500 MB (Photoshop .psdt review is coming soon)', 'Print: CMYK at 300 ppi. Digital: RGB at 150 ppi, in every image, hidden ones too', 'Images in hidden layers, outside the artboard or reaching past its edge, and images left in the file unused', 'No linked images', 'No spot or Pantone colors in swatches or in the artwork, swatches and images in the document’s color mode', 'Page and artboard sizes']],
    ['fonts', ['Adobe Fonts only, looked up on fonts.adobe.com', 'Arial is the one system font allowed', 'Variable fonts are flagged, even from Adobe Fonts']],
    ['preview', ['Thumbnail.jpg: 2048 x 1424 px, RGB, 72 ppi or more', 'Preview1.jpg: 2048 px wide, 1536 to 6144 px high, RGB, 72 ppi or more', 'Text on the pictures read and checked']],
    ['iptext', ['Spelling (lorem ipsum is skipped)', `${brandList().filter(b => !b.image).length} brand, product, character and event names from ${BRAND_GROUPS.length - 1} categories, in text, on the JPGs, in layer and file names`, 'Trademark signs (™, ®)', 'Real years (Adobe asks for 20XX)']],
    ['ipasset', ['Logos, mascots, characters and restricted landmarks, found by AI on the preview, every page with hidden layers shown, and hidden or off-artboard images']],
    ['similar', ['Templates that look almost the same as others in the batch or earlier reviews']],
    ['metadata', ['The metadata CSV: file name, title, 5 to 49 keywords, category, color space, size, pages, disclaimer']],
  ]
  return <details className="md3-help fr-help"><summary><CircleHelp size={18} aria-hidden="true" /> Help &amp; what it checks <ChevronDown size={18} aria-hidden="true" /></summary><div className="fr-what">
    <ul className="fr-how">
      <li>Give one ZIP or folder per template: the template file (AIT or INDT), Thumbnail.jpg and Preview1.jpg. A single SVG checks just the design.</li>
      <li>Add the metadata CSV to check it too. For InDesign, a PDF export with the same name gives red marks on the pages.</li>
      <li>Your files stay on your computer. Small copies of the preview and pages go to the AI logo check. The list of problems and a tiny picture are kept in your account, so the next check can show what was fixed.</li>
      <li>Photoshop (PSDT) review is coming soon.</li>
    </ul>
    <div className="fr-what-grid">{rows.map(([g, list]) => <div key={g}><strong>{GROUPS.find(x => x.id === g)?.label}</strong><ul>{list.map(t => <li key={t}>{t}</li>)}</ul></div>)}</div>
    <p className="adm-hint">Based on Adobe Stock’s rules for design template contributors. Some things can only be judged by a person, so each template also gets a checklist.</p>
  </div></details>
}

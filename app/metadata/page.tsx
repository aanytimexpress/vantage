'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle } from '@/components/icons/AlertTriangle'
import { ArrowLeft } from '@/components/icons/ArrowLeft'
import { Check } from '@/components/icons/Check'
import { CheckCircle2 } from '@/components/icons/CheckCircle2'
import { ChevronDown } from '@/components/icons/ChevronDown'
import { Copy } from '@/components/icons/Copy'
import { Download } from '@/components/icons/Download'
import { FileImage } from '@/components/icons/FileImage'
import { FolderArchive } from '@/components/icons/FolderArchive'
import { FolderOpen } from '@/components/icons/FolderOpen'
import { Gauge } from '@/components/icons/Gauge'
import { HardDriveDownload } from '@/components/icons/HardDriveDownload'
import { GripVertical } from '@/components/icons/GripVertical'
import { History } from '@/components/icons/History'
import { Loader2 } from 'lucide-react'
import { LogIn } from '@/components/icons/LogIn'
import { Pencil } from '@/components/icons/Pencil'
import { Plus } from '@/components/icons/Plus'
import { RefreshCw } from '@/components/icons/RefreshCw'
import { Replace } from '@/components/icons/Replace'
import { RotateCcw } from '@/components/icons/RotateCcw'
import { Save } from '@/components/icons/Save'
import { Search } from '@/components/icons/Search'
import { Settings2 } from '@/components/icons/Settings2'
import { ShieldCheck } from '@/components/icons/ShieldCheck'
import { SlidersHorizontal } from '@/components/icons/SlidersHorizontal'
import { Sparkles } from '@/components/icons/Sparkles'
import { Trash2 } from '@/components/icons/Trash2'
import { UploadCloud } from '@/components/icons/UploadCloud'
import { Wand2 } from '@/components/icons/Wand2'
import { Wrench } from '@/components/icons/Wrench'
import { X } from '@/components/icons/X'
import { XCircle } from '@/components/icons/XCircle'
import { track } from '@/lib/track'
import { addKeywords, AI_TAGS, categoryName, cleanKeywords, findBrand, MAX_KEYWORDS, tidyKeywords, uniqueKeywords } from '@/lib/adobe-metadata'
import { readJpegMeta } from '@/lib/template-csv/jpeg-meta'
import { shortenA4 } from '@/lib/print-size'
import { ADOBE, describeArt, jpegSize, readArtInfo, TEMPLATE_EXT, writeJpegMeta, writeTemplateMeta } from '@/lib/stock-files'
import { indesignXmp, isIndesignFile } from '@/lib/indesign'
import type JSZip from 'jszip'
import '../tools/tools.css'
import './metadata.css'

// A page or option count in a Comments text: "16 Pages", "1 Page", "3 Options".
const PAGES_RE = /(\d+)\s*(pages?|options?)\b/i
const TOOL = 'adobe-stock-metadata-generator'
const MAX_KW = MAX_KEYWORDS
const TYPES = ['image/jpeg', 'image/png', 'image/webp']
type Status = 'pending' | 'processing' | 'done' | 'failed'
// A template folder from a ZIP: the template file, its JPG previews, and the size/pages line for Comments.
// fileMb, thumb and prev feed the Adobe Stock checks: template size, and the Thumbnail.jpg / Preview1.jpg sizes (null = missing).
// dir: where Thumbnail.jpg / Preview1.jpg belong (the template's folder). autoComment: what was read from the file.
type Bundle = { zipId: string; folder: string; dir: string; ait: string | null; images: string[]; comment: string; autoComment: string; pagesUnsure?: boolean; damaged?: boolean; written?: string; fileMb?: number; thumb?: [number, number] | null; prev?: [number, number] | null; thumbPath?: string; prevPath?: string }
type Item = { id: string; file: File; thumb: string; image?: string; hash?: string; category?: number; reused?: 'server' | 'local'; manual?: boolean; status: Status; title: string; keywords: string[]; templateType: string; error?: string; note?: string; busy?: '' | 'all' | 'title' | 'keywords'; selected: boolean; bundle?: Bundle; savedSig?: string }
const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1)
const dirOf = (path: string) => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
const IMG_EXT = /\.(jpe?g|png|webp)$/i
const stemOf = (path: string) => baseName(path).replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '')
const under = (dir: string, parent: string) => parent === '' || dir === parent || dir.startsWith(parent + '/')
type Unit = { label: string; dir: string; stem: string; templates: string[]; images: string[] }
// Works out which preview images belong to which template file, whatever the folder layout:
// one folder per template, previews in a sub-folder ("Template/Preview/1.jpg"), previews in a sibling folder
// ("Pack/Files/x.ait" + "Pack/Previews/x.jpg"), or many templates side by side in one folder (matched by
// file name). The same template saved twice (x.ai + x.ait) counts once. Images that match no template become
// image-only items, one per folder.
function groupTemplates(paths: string[], fallback: string): Unit[] {
  const units: Unit[] = []
  for (const t of paths.filter(p => TEMPLATE_EXT.test(p))) {
    const dir = dirOf(t), stem = stemOf(t)
    let u = units.find(x => x.dir === dir && x.stem === stem)
    if (!u) units.push(u = { label: '', dir, stem, templates: [], images: [] })
    u.templates.push(t)
  }
  const byName = (img: string, list: Unit[]) => {
    const s = stemOf(img)
    const hits = list.filter(u => u.stem && (s.startsWith(u.stem) || u.stem.startsWith(s) || s.includes(u.stem)))
    return hits.length ? hits.sort((a, b) => b.stem.length - a.stem.length)[0] : null
  }
  const loose = new Map<string, string[]>()
  for (const img of paths.filter(p => IMG_EXT.test(p))) {
    const dir = dirOf(img)
    let pick: Unit | null = null
    // 1. A template in this folder or a parent folder (the nearest one wins).
    const around = units.filter(u => under(dir, u.dir))
    if (around.length) {
      const near = Math.max(...around.map(u => u.dir.length))
      const nearest = around.filter(u => u.dir.length === near)
      pick = nearest.length === 1 ? nearest[0] : byName(img, nearest)
    } else {
      // 2. A template in a sibling folder: climb until a parent holds templates.
      for (let parent = dirOf(dir); ; parent = dirOf(parent)) {
        const below = units.filter(u => under(u.dir, parent))
        if (below.length) { pick = below.length === 1 ? below[0] : byName(img, below); break }
        if (!parent) break
      }
    }
    if (pick) pick.images.push(img)
    else loose.set(dir, [...(loose.get(dir) ?? []), img])
  }
  const sameDir = (u: Unit) => units.filter(x => x.dir === u.dir).length > 1
  for (const u of units) u.label = (u.dir || fallback) + (sameDir(u) ? ` / ${baseName(u.templates[0]).replace(/\.[^.]+$/, '')}` : '')
  const out = [...units]
  for (const [dir, images] of loose) out.push({ label: dir || fallback, dir, stem: '', templates: [], images })
  return out.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
}
// Reads every file inside a dropped folder (Chrome, Edge, Firefox and Safari all support this API).
async function readEntry(entry: FileSystemEntry, prefix = ''): Promise<{ path: string; file: File }[]> {
  if (entry.isFile) return [{ path: prefix + entry.name, file: await new Promise<File>((ok, fail) => (entry as FileSystemFileEntry).file(ok, fail)) }]
  if (!entry.isDirectory) return []
  const reader = (entry as FileSystemDirectoryEntry).createReader()
  const children: FileSystemEntry[] = []
  for (;;) { const batch = await new Promise<FileSystemEntry[]>((ok, fail) => reader.readEntries(ok, fail)); if (!batch.length) break; children.push(...batch) }
  return (await Promise.all(children.map(c => readEntry(c, prefix + entry.name + '/')))).flat()
}
// ---- Edit a folder in place (File System Access API: desktop Chrome, Edge and Opera). The user picks a folder
// once and allows editing; on save, only the files that get metadata are rewritten in that same folder, so
// nothing has to be downloaded. Other browsers keep the Download ZIP flow.
type Dir = FileSystemDirectoryHandle
type RW = { mode: 'readwrite' }
type PermDir = Dir & { queryPermission?(o: RW): Promise<PermissionState>; requestPermission?(o: RW): Promise<PermissionState> }
type PickerWindow = Window & { showDirectoryPicker?(o?: { mode?: 'read' | 'readwrite'; id?: string; startIn?: FileSystemHandle }): Promise<Dir> }
type ResolveDir = Dir & { resolve?(child: FileSystemHandle): Promise<string[] | null> }
const canEditInPlace = () => typeof window !== 'undefined' && typeof (window as PickerWindow).showDirectoryPicker === 'function'
const partsOf = (path: string) => path.split('/').filter(Boolean)
async function dirFor(root: Dir, path: string, create: boolean) {
  const parts = partsOf(path)
  let dir = root
  for (const s of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(s, { create })
  return { dir, name: parts[parts.length - 1] }
}
async function fileExists(root: Dir, path: string) {
  try { const { dir, name } = await dirFor(root, path, false); await dir.getFileHandle(name); return true } catch { return false }
}
// The browser writes to a temporary copy and swaps it in on close, so a failed write leaves the original as it was.
async function writeFile(root: Dir, path: string, bytes: Uint8Array) {
  const { dir, name } = await dirFor(root, path, true)
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable()
  try { await w.write(new Blob([bytes as BlobPart])); await w.close() } catch (e) { await w.abort().catch(() => {}); throw e }
  // Checked before the old file of a renamed template is removed.
  if ((await (await dir.getFileHandle(name)).getFile()).size !== bytes.length) throw new Error(`${name} was not written completely`)
}
// The file as it is in the folder right now: a template edited in its own app after it was dropped here is never
// replaced by the older copy this page has in memory. A file that can't be read is not written either.
async function readFresh(root: Dir, path: string) {
  const { dir, name } = await dirFor(root, path, false)
  return new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer())
}
async function removeFile(root: Dir, path: string) {
  try { const { dir, name } = await dirFor(root, path, false); await dir.removeEntry(name) } catch { /* already gone */ }
}
// Every file in the picked folder and its sub-folders (hidden files and __MACOSX left out).
async function readDir(dir: Dir, prefix = ''): Promise<{ path: string; file: File }[]> {
  const out: { path: string; file: File }[] = []
  for await (const h of (dir as unknown as { values(): AsyncIterable<FileSystemHandle> }).values()) {
    if (h.name.startsWith('.') || h.name === '__MACOSX') continue
    if (h.kind === 'file') out.push({ path: prefix + h.name, file: await (h as FileSystemFileHandle).getFile() })
    else out.push(...await readDir(h as Dir, prefix + h.name + '/'))
  }
  return out
}
const hasWrite = async (dir: Dir) => { const d = dir as PermDir; return !d.queryPermission || await d.queryPermission({ mode: 'readwrite' }).catch(() => 'denied') === 'granted' }
async function allowWrite(dir: Dir) {
  const d = dir as PermDir, o: RW = { mode: 'readwrite' }
  if (!d.queryPermission || !d.requestPermission) return true
  if (await d.queryPermission(o) === 'granted') return true
  return await d.requestPermission(o) === 'granted'
}
// Where child sits inside parent, as folder names ([] = the same folder). null when it isn't inside.
const pathInside = async (parent: Dir, child: Dir) => (await (parent as ResolveDir).resolve?.(child).catch(() => null)) ?? null
// Folders given with edit permission are remembered in this browser (IndexedDB), so templates dropped or chosen
// later from inside one of them need no new folder choice: the remembered folder's permission covers them.
// Chrome then asks at most "Allow" once per visit (or never, with "Allow on every visit").
function rootsDb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return new Promise(resolve => {
    try {
      const open = indexedDB.open('bappi-asm', 1)
      open.onupgradeneeded = () => open.result.createObjectStore('kv')
      open.onerror = () => resolve(undefined)
      open.onsuccess = () => {
        try {
          const tx = open.result.transaction('kv', mode), req = fn(tx.objectStore('kv'))
          req.onsuccess = () => resolve(req.result); req.onerror = () => resolve(undefined)
          tx.oncomplete = () => open.result.close()
        } catch { resolve(undefined) }
      }
    } catch { resolve(undefined) }
  })
}
const loadRoots = async () => ((await rootsDb<Dir[]>('readonly', s => s.get('roots'))) ?? []).filter(Boolean)
async function rememberRoot(dir: Dir) {
  try {
    const kept: Dir[] = []
    for (const d of await loadRoots()) if (!await d.isSameEntry(dir).catch(() => false)) kept.push(d)
    await rootsDb('readwrite', s => s.put([dir, ...kept].slice(0, 8), 'roots'))
  } catch { /* remembering is only a convenience */ }
}
// The same folder reached through a parent folder, so it shares the parent's permission. null when it isn't inside.
async function inside(parent: Dir, child: Dir) {
  const path = await pathInside(parent, child)
  if (!path) return null
  let dir = parent
  for (const s of path) dir = await dir.getDirectoryHandle(s)
  return dir
}
// Edit permission for several folders with as few of Chrome's "Allow" prompts as it allows. Chrome asks once
// per folder and never per file. A folder inside one remembered from before, or inside another folder given here,
// is reached through that outer folder and shares its single Allow. Only separate folders side by side need one
// Allow each: Chrome has no way to give them one together. Returns the handle to write each folder through
// (null where it was refused) and how many Allow prompts were shown.
async function grantFor(dirs: Dir[]) {
  const out = new Map<Dir, Dir | null>()
  let asked = 0
  const ask = async (d: Dir) => { if (await hasWrite(d)) return true; asked++; return await allowWrite(d).catch(() => false) }
  let left = [...dirs]
  for (const root of await loadRoots()) {
    if (!left.length) break
    const found: Dir[] = []
    for (const d of left) if (await pathInside(root, d)) found.push(d)
    if (!found.length || !await ask(root)) continue
    for (const d of found) {
      const h = await inside(root, d).catch(() => null)
      if (h) { out.set(d, h); left = left.filter(x => x !== d) }
    }
  }
  // Of the rest, only the outermost ones are asked for; one inside another (or the same folder twice) goes through it.
  const tops: Dir[] = []
  for (const [k, d] of left.entries()) {
    let under = false
    for (const [j, o] of left.entries()) {
      if (j === k) continue
      const path = await pathInside(o, d)
      if (path && (path.length > 0 || j < k)) { under = true; break }
    }
    if (!under) tops.push(d)
  }
  const granted: Dir[] = []
  for (const t of tops) { const ok = await ask(t); out.set(t, ok ? t : null); if (ok) granted.push(t) }
  for (const d of left) if (!out.has(d)) {
    let h: Dir | null = null
    for (const t of granted) if (await pathInside(t, d)) { h = await inside(t, d).catch(() => null); if (h) break }
    out.set(d, h)
  }
  for (const t of granted.reverse()) await rememberRoot(t)
  return { out, asked }
}
// What one export step hands to its destination (the ZIP, or the folder on disk). from is the file's path in
// the source (null for a new Thumbnail.jpg / Preview1.jpg); to is where it should end up; changed is false for
// files that are copied as they are. Returns the path the file was actually saved at.
type Emit = (e: { from: string | null; to: string; bytes: Uint8Array; date?: Date; changed: boolean; template?: boolean }) => Promise<string>
type Stats = { aitSkipped: number; jpgFailed: number; made: number; files: number }

// A file name Windows and Adobe Stock both accept: no \ / : * ? " < > | and no dot or space at the end.
const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 120)
// The template file is renamed to the title (the extension is kept); until there is a title it keeps its own name.
const aitName = (i: Item) => {
  const file = baseName(i.bundle!.ait!)
  const dot = file.lastIndexOf('.')
  const ext = dot > 0 ? file.slice(dot) : ''
  const name = safeName(i.title)
  return (name || (dot > 0 ? file.slice(0, dot) : file)) + ext
}
// The name Adobe Stock sees: the template file for a folder, otherwise the image itself.
const nameOf = (i: Item) => i.bundle?.ait ? aitName(i) : i.file.name
const downloadBlob = (name: string, blob: Blob) => {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
type Config = { configured: boolean; maxUploadMb: number; maxBatch: number; concurrency: number; isAdmin: boolean; usedToday?: number }
type Saved = { id: number; filename: string; title: string; keywords: string[]; templateType: string; category: number | null; createdAt: string }

// Shrinks the preview before sending: 1024px is plenty for the AI to read a design, and smaller images are
// answered faster and use less of the AI provider's limit.
async function prepare(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]
}
// Adobe Stock's Thumbnail.jpg / Preview1.jpg made from the user's own image. The whole design always stays
// visible: when its shape differs from Adobe's size, the free space is filled with a soft, blurred copy of
// the same image instead of plain bars. Preview height follows the design (1536-6144 px at 2048 px wide).
async function adobeJpeg(src: Blob, kind: 'thumbnail' | 'preview'): Promise<Uint8Array> {
  const bmp = await createImageBitmap(src)
  const w = kind === 'thumbnail' ? ADOBE.thumbnail.w : ADOBE.preview.w
  const h = kind === 'thumbnail' ? ADOBE.thumbnail.h : Math.min(ADOBE.preview.maxH, Math.max(ADOBE.preview.minH, Math.round(w * bmp.height / bmp.width)))
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h)
  const fit = Math.min(w / bmp.width, h / bmp.height)
  const dw = bmp.width * fit, dh = bmp.height * fit
  if (Math.abs(dw - w) > 2 || Math.abs(dh - h) > 2) {
    const cover = Math.max(w / bmp.width, h / bmp.height)
    ctx.filter = 'blur(48px) saturate(1.1)'
    ctx.drawImage(bmp, (w - bmp.width * cover) / 2, (h - bmp.height * cover) / 2, bmp.width * cover, bmp.height * cover)
    ctx.filter = 'none'
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(0, 0, w, h)
  }
  ctx.drawImage(bmp, (w - dw) / 2, (h - dh) / 2, dw, dh)
  bmp.close()
  const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob(b => b ? ok(b) : fail(new Error('JPEG')), 'image/jpeg', 0.92))
  return new Uint8Array(await blob.arrayBuffer())
}
const sizeOk = (d: [number, number] | null | undefined, kind: 'thumbnail' | 'preview') => !!d && (kind === 'thumbnail'
  ? d[0] === ADOBE.thumbnail.w && d[1] === ADOBE.thumbnail.h
  : d[0] === ADOBE.preview.w && d[1] >= ADOBE.preview.minH && d[1] <= ADOBE.preview.maxH)
const csvCell = (v: string) => `"${v.replaceAll('"', '""')}"`
const download = (name: string, text: string, type: string) => {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}

// ---- Saved in this browser: options, presets and finished results (by image fingerprint), so a page
// reload or adding the same design again never needs the AI a second time.
// makeImages: build Adobe's Thumbnail.jpg / Preview1.jpg at the right size when missing or wrong.
// adobeZips: also put one upload-ready ZIP per template (template + Thumbnail.jpg + Preview1.jpg) in the download.
type Opts = { hint: string; aiMade: boolean; aiLast: boolean; reuse: boolean; avoid: string; makeImages: boolean; adobeZips: boolean }
const DEFAULT_OPTS: Opts = { hint: '', aiMade: true, aiLast: true, reuse: true, avoid: '', makeImages: true, adobeZips: true }
type Cached = { title: string; keywords: string[]; category?: number; templateType: string; comment?: string; at: number }
const OPTS_KEY = 'bappi-asm-opts', PRESETS_KEY = 'bappi-asm-presets', CACHE_KEY = 'bappi-asm-cache'
const load = <T,>(key: string, fallback: T): T => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) as T : fallback } catch { return fallback } }
const save = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage full or blocked: nothing to do */ } }
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
const fingerprint = async (file: File) => { try { return hex(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())) } catch { return undefined } }
const wordList = (text: string) => [...new Set(text.split(/[,\n;]+/).map(w => w.trim().toLowerCase()).filter(Boolean))]
// Share of the smaller keyword list that also appears in the other one (1 = one list contains the other).
const overlap = (a: string[], b: string[]) => { if (!a.length || !b.length) return 0; const B = new Set(b); return a.filter(k => B.has(k)).length / Math.min(a.length, b.length) }

// ---- English / Bangla
const TEXT = {
  en: {
    lead: 'AI keywords, title and category for your Adobe Stock templates.',
    work: 'Workspace', history: 'My history', s1: 'Add templates', s2: 'Generate with AI', s3: 'Download',
    drop: 'Drop folders, ZIPs or files here', more: 'Add more templates', moreHint: 'Folder, ZIP or files', pickFiles: 'Choose files or ZIP', pickFolder: 'Choose a folder',
    jpgHead: 'What goes into each JPG', jpgTags: 'the AI keywords, up to 40', jpgComments: 'size and page count from the template file', jpgNote: 'Title and Subject are left empty. The template file is renamed to the AI title.',
    options: 'Options', note: 'Note for the AI (optional)', noteHint: 'Used only if it matches what’s in the image.', aiMade: 'Made with generative AI', aiLast: 'Put AI tags last',
    reuse: 'Reuse earlier results', avoid: 'Never use these words', avoidHint: 'Comma separated. Removed from every result.',
    presets: 'Presets', savePreset: 'Save as preset', presetName: 'Preset name', noPresets: 'No presets yet',
    templates: 'Templates', ready: 'Ready', waiting: 'Waiting', inProgress: 'In progress', failed: 'Failed', usedToday: 'AI used today',
    selectAll: 'Select all ready', bulk: 'Edit many at once', addKw: 'Add keywords to selected', removeKw: 'Remove a keyword from selected', find: 'Find', replaceWith: 'Replace with', apply: 'Apply',
    kwHead: 'Keywords', commentsHead: 'Comments', titleHead: 'Title', category: 'Category',
    waitText: 'Ready for AI', manual: 'Write manually', saveEdits: 'Save to my history',
    reusedServer: 'From your history', reusedLocal: 'Restored', manualBadge: 'Written by hand',
    dupTitle: 'Same title as', dupKw: 'Keywords almost the same as', generate: 'Generate', stop: 'Stop', retry: 'Retry failed', zip: 'Download ZIP', export: 'Export', clear: 'Remove everything',
    waitingAi: 'waiting for AI', readyDl: 'ready to download', generating: 'Generating…', edit: 'Edit', cancel: 'Cancel', saveBtn: 'Save', search: 'Search titles, keywords, files…', del: 'Delete', delAll: 'Delete all',
  },
} as const


function KeywordEditor({ keywords, onChange }: { keywords: string[]; onChange: (k: string[]) => void }) {
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<number | null>(null)
  const [editText, setEditText] = useState('')
  const drag = useRef<number | null>(null)
  const [msg, setMsg] = useState('')
  // Adobe Stock keywords are single words: anything typed or pasted is split into words. New words always
  // get in; on a full list the last keywords make room. Anything left out is explained under the box.
  const add = (text: string) => {
    if (!text.trim()) return
    const r = addKeywords(keywords, text, MAX_KW)
    if (r.added.length) onChange(r.keywords)
    setDraft('')
    setMsg([
      r.added.length ? `Added: ${r.added.join(', ')}` : '',
      r.dropped.length ? `Removed to stay at ${MAX_KW}: ${r.dropped.join(', ')}` : '',
      ...r.skipped.map(x => `“${x.word}” not added (${x.reason})`),
    ].filter(Boolean).join(' · '))
  }
  const move = (from: number, to: number) => { if (from === to) return; const next = [...keywords]; const [k] = next.splice(from, 1); next.splice(to, 0, k); onChange(next) }
  const saveEdit = () => {
    if (editing === null) return
    // An edited keyword that turns into several words replaces the old one with each word, in place.
    const words = cleanKeywords([editText], false, 99)
    const next = [...keywords.slice(0, editing), ...words, ...keywords.slice(editing + 1)]
    onChange(uniqueKeywords(next).slice(0, MAX_KW)); setEditing(null)
  }
  return <div className="md-kw">
    <div className="md-chips">
      {keywords.map((k, i) => <span key={`${k}-${i}`} className={`md-chip${i < 10 ? ' pri' : ''}`} draggable={editing !== i}
        onDragStart={() => { drag.current = i }} onDragOver={e => e.preventDefault()} onDrop={() => { if (drag.current !== null) move(drag.current, i); drag.current = null }}>
        <GripVertical size={12} aria-hidden="true" className="md-grip" />
        <em>{i + 1}</em>
        {editing === i
          ? <input autoFocus value={editText} onChange={e => setEditText(e.target.value)} onBlur={saveEdit} onKeyDown={e => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') setEditing(null) }} aria-label={`Edit keyword ${i + 1}`} />
          : <button className="md-chip-text" onDoubleClick={() => { setEditing(i); setEditText(k) }} title="Double-click to edit, drag to reorder">{k}</button>}
        <button className="md-chip-x" onClick={() => onChange(keywords.filter((_, j) => j !== i))} aria-label={`Remove ${k}`}><X size={12} /></button>
      </span>)}
    </div>
    <div className="md-add">
      <input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(draft) } }} onPaste={e => { const t = e.clipboardData.getData('text'); if (/[,\n;]/.test(t)) { e.preventDefault(); add(t) } }} placeholder={keywords.length >= MAX_KW ? `Add keywords (list is full: the last ones make room)` : 'Add keywords (Enter or comma)'} aria-label="Add keyword" />
      <button className="tl-copy" onClick={() => add(draft)} disabled={!draft.trim()}><Plus size={13} /> Add</button>
    </div>
    {msg && <p className="md-kwmsg" role="status">{msg}</p>}
  </div>
}

export default function AdobeMetadataGenerator() {
  const [config, setConfig] = useState<Config | null>(null)
  // Anyone can open the tool; generating with AI needs a free account (the API answers 401 when signed out).
  const [signedOut, setSignedOut] = useState(false)
  const [items, setItems] = useState<Item[]>([])
  const [hint, setHint] = useState('')
  const [aiMade, setAiMade] = useState(DEFAULT_OPTS.aiMade)
  const [aiLast, setAiLast] = useState(DEFAULT_OPTS.aiLast)
  const [reuse, setReuse] = useState(DEFAULT_OPTS.reuse)
  const [avoid, setAvoid] = useState('')
  const [makeImages, setMakeImages] = useState(DEFAULT_OPTS.makeImages)
  const [adobeZips, setAdobeZips] = useState(DEFAULT_OPTS.adobeZips)
  const [presets, setPresets] = useState<Record<string, Opts>>({})
  const [presetName, setPresetName] = useState('')
  const [bulk, setBulk] = useState({ add: '', remove: '', find: '', replace: '' })
  const [showBulk, setShowBulk] = useState(false)
  const [editing, setEditing] = useState<{ id: number; title: string; keywords: string; category: number | null } | null>(null)
  const t = (k: keyof typeof TEXT.en) => TEXT.en[k]
  const [running, setRunning] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [tab, setTab] = useState<'work' | 'history'>('work')
  const [showSettings, setShowSettings] = useState(false) // the settings panel under the empty drop box
  const [history, setHistory] = useState<Saved[] | null>(null)
  const [toast, setToast] = useState('')
  const [finished, setFinished] = useState<{ ids: string[]; stopped: boolean } | null>(null) // the popup after Generate
  const [filter, setFilter] = useState<'all' | 'attention' | 'ready' | 'waiting'>('all')
  const [openKw, setOpenKw] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState('')
  const folderInput = useRef<HTMLInputElement>(null)
  const itemsRef = useRef<Item[]>([])
  const stop = useRef(false)
  itemsRef.current = items

  const loadConfig = () => fetch('/api/tools/adobe-metadata').then(async r => { if (r.status === 401) { setSignedOut(true); return } setSignedOut(false); setConfig(await r.json()) }).catch(() => setConfig(c => c ?? { configured: false, maxUploadMb: 20, maxBatch: 200, concurrency: 3, isAdmin: false }))
  useEffect(() => { track(TOOL, 'open'); void loadConfig() }, [])
  // Options and presets come back from this browser.
  const loaded = useRef(false)
  useEffect(() => {
    const saved = load<Partial<Opts> & { v?: number }>(OPTS_KEY, {})
    const o = { ...DEFAULT_OPTS, ...saved }
    if (saved.v !== 2) o.aiMade = true // "Made with AI" became the default on 24 Dec 2026; choices saved before that are switched on once
    setHint(o.hint); setAiMade(o.aiMade); setAiLast(o.aiLast); setReuse(o.reuse); setAvoid(o.avoid); setMakeImages(o.makeImages); setAdobeZips(o.adobeZips)
    setPresets(load(PRESETS_KEY, {}))
    loaded.current = true
  }, [])
  const opts: Opts = { hint, aiMade, aiLast, reuse, avoid, makeImages, adobeZips }
  useEffect(() => { if (loaded.current) save(OPTS_KEY, { ...opts, v: 2 }) }, [hint, aiMade, aiLast, reuse, avoid, makeImages, adobeZips]) // eslint-disable-line react-hooks/exhaustive-deps
  const applyPreset = (name: string) => { const o = presets[name]; if (!o) return; setHint(o.hint); setAiMade(o.aiMade); setAiLast(o.aiLast); setReuse(o.reuse); setAvoid(o.avoid); say(`${name} ✓`) }
  const savePreset = () => { const name = presetName.trim(); if (!name) return; const next = { ...presets, [name]: opts }; setPresets(next); save(PRESETS_KEY, next); setPresetName(''); say(`${name} ✓`) }
  const deletePreset = (name: string) => { const next = { ...presets }; delete next[name]; setPresets(next); save(PRESETS_KEY, next) }
  // Finished results are kept in this browser by image fingerprint (newest 500), so a reload loses nothing:
  // add the same files again and they come back ready, with any hand edits.
  useEffect(() => {
    const done = items.filter(i => i.status === 'done' && i.hash)
    if (!done.length) return
    const timer = setTimeout(() => {
      const cache = load<Record<string, Cached>>(CACHE_KEY, {})
      for (const i of done) cache[i.hash!] = { title: i.title, keywords: i.keywords, category: i.category, templateType: i.templateType, comment: i.bundle?.comment, at: Date.now() }
      const keep = Object.entries(cache).sort((a, b) => b[1].at - a[1].at).slice(0, 500)
      save(CACHE_KEY, Object.fromEntries(keep))
    }, 800)
    return () => clearTimeout(timer)
  }, [items])
  // Fingerprints new items. An earlier result is never restored: the same files always get fresh tags.
  const identify = async (list: Item[]) => {
    for (const it of list) {
      const hash = await fingerprint(it.file)
      setItems(c => c.map(i => i.id !== it.id ? i : { ...i, hash }))
    }
  }
  // Options stay open until the first templates are added, then fold away to give the list room.
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2200); return () => clearTimeout(t) }, [toast])
  const say = (text: string) => setToast(text)
  const copy = (text: string, what: string) => { navigator.clipboard?.writeText(text).then(() => say(`${what} copied`), () => say('Copy failed')) }
  // Keywords are made unique on every change, whatever produced them (AI, reuse, typing, bulk edit).
  // The ref is patched at once too, so a folder save that runs right after sees the new values.
  const patchItems = (fn: (c: Item[]) => Item[]) => { itemsRef.current = fn(itemsRef.current); setItems(fn) }
  const update = (id: string, changes: Partial<Item>) => patchItems(c => c.map(i => i.id === id ? { ...i, ...changes, ...(changes.keywords ? { keywords: uniqueKeywords(changes.keywords).slice(0, MAX_KW) } : {}) } : i))

  // Opens a ZIP of template folders. Each folder becomes one item: its preview is analysed by the AI, its
  // template file gives the page size and page count for Comments, and everything is written back on export.
  const zips = useRef(new Map<string, { zip: JSZip; name: string }>())
  // Folders opened for editing in place (Choose folder or a drop): the folder each came from, where Save into folder writes.
  const folders = useRef(new Map<string, Dir>())
  const [inPlaceOk, setInPlaceOk] = useState(false)
  useEffect(() => { setInPlaceOk(canEditInPlace()) }, [])
  const [zipBusy, setZipBusy] = useState('')
  // Every way of adding templates ends up here as one ZIP-like source: a real ZIP (ZIPs inside it are opened
  // too), a dropped or chosen folder, or loose template files with their previews.
  const openSource = async (zip: JSZip, name: string, folder?: Dir, note = '') => {
    const zipId = crypto.randomUUID()
    zips.current.set(zipId, { zip, name })
    if (folder) folders.current.set(zipId, folder)
    const paths: string[] = []
    zip.forEach((path, entry) => { if (!entry.dir && !/(^|\/)(__MACOSX|\.)/.test(path)) paths.push(path) })
    const accepted: Item[] = []
    const skipped: string[] = []
    for (const unit of groupTemplates(paths, name.replace(/\.zip$/i, ''))) {
      const folder = unit.label
      const pics = unit.images
      // The AI looks at Adobe's Preview1.jpg when there is one, then any preview, then any image that isn't the thumbnail.
      const preview = pics.find(p => baseName(p) === ADOBE.preview.name) ?? pics.find(p => /preview/i.test(baseName(p))) ?? pics.find(p => !/thumb/i.test(baseName(p))) ?? pics[0]
      if (!preview) { skipped.push(`${folder}: no preview image`); continue }
      if (itemsRef.current.length + accepted.length >= (config?.maxBatch ?? 200)) { skipped.push(`${folder}: batch limit is ${config?.maxBatch ?? 200}`); continue }
      // Prefer the template formats Adobe Stock asks for (.ait, .indt, .psdt) over a working copy of the same design.
      const ait = unit.templates.find(p => /\.(ait|indt|psdt)$/i.test(p)) ?? unit.templates[0] ?? null
      setZipBusy(`Reading ${folder}…`)
      let comment = '', fileMb: number | undefined, pagesUnsure = false, damaged = false
      if (ait) {
        const bytes = await zip.file(ait)!.async('uint8array')
        damaged = /\.ind[td]$/i.test(ait) && (!isIndesignFile(bytes) || !indesignXmp(bytes))
        fileMb = bytes.length / 1048576
        const info = await readArtInfo(bytes, ait).catch(() => null)
        comment = info ? describeArt(info) : ''
        pagesUnsure = !!info?.unsure
      }
      // No page count found in the template: use the size and pages already written
      // in the preview's Comments, e.g. "A4, 16 Pages" typed earlier. The size read from the template wins.
      if (!PAGES_RE.test(comment)) {
        for (const p of [preview, ...pics.filter(x => x !== preview)]) {
          const saved = await zip.file(p)!.async('uint8array').then(b => shortenA4(readJpegMeta(b).comment.trim())).catch(() => '')
          if (!saved) continue
          const pm = saved.match(PAGES_RE)
          comment = comment ? (pm ? `${comment}, ${pm[1]} ${/^opt/i.test(pm[2]) ? (pm[1] === '1' ? 'Option' : 'Options') : pm[1] === '1' ? 'Page' : 'Pages'}` : comment) : saved
          break
        }
      }
      const dims = async (name: string) => { const p = pics.find(x => baseName(x) === name); return p ? jpegSize(await zip.file(p)!.async('uint8array')) ?? [0, 0] as [number, number] : null }
      const thumb = await dims(ADOBE.thumbnail.name), prev = await dims(ADOBE.preview.name)
      const ext = preview.split('.').pop()!.toLowerCase()
      const blob = await zip.file(preview)!.async('blob')
      const img = new File([blob], baseName(preview), { type: ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg' })
      accepted.push({ id: crypto.randomUUID(), file: img, thumb: URL.createObjectURL(img), status: 'pending', title: '', keywords: [], templateType: '', selected: true,
        bundle: { zipId, folder, dir: dirOf(ait ?? preview), ait, images: pics.filter(p => /\.jpe?g$/i.test(p)), comment, autoComment: comment, pagesUnsure, damaged, fileMb, thumb, prev, thumbPath: pics.find(x => baseName(x) === ADOBE.thumbnail.name), prevPath: pics.find(x => baseName(x) === ADOBE.preview.name) } })
    }
    setItems(c => [...c, ...accepted])
    void identify(accepted)
    const noSize = accepted.filter(i => i.bundle?.ait && !i.bundle.comment).length
    say(`${accepted.length} template${accepted.length === 1 ? '' : 's'} added${skipped.length ? `, ${skipped.length} skipped (${skipped[0]})` : ''}${noSize ? ` · ${noSize} without a size, please type it` : ''}${note}`)
  }
  // A folder (dropped or chosen): packed into an in-memory ZIP (nothing is uploaded) so its templates can be
  // grouped and read. folder: the real folder on disk when editing in place, where Save into folder writes.
  // Only folders are taken: ZIP files inside a folder are left out, because their files can't be edited in place.
  const addFiles = async (list: { path: string; file: File }[], name: string, folder?: Dir) => {
    setZipBusy(`Reading ${name}…`)
    try {
      const { default: JSZipLib } = await import('jszip')
      const zip = new JSZipLib()
      let zipsInside = 0
      for (const { path, file } of list) {
        if (/\.zip$/i.test(path)) zipsInside++
        else zip.file(path, file, { date: new Date(file.lastModified) })
      }
      await openSource(zip, name, folder, zipsInside ? ` · ${zipsInside} ZIP file${zipsInside === 1 ? '' : 's'} inside left out (unzip ${zipsInside === 1 ? 'it' : 'them'} first)` : '')
    } catch { say(`${name} could not be read`) }
    finally { setZipBusy('') }
  }
  const onlyFolders = () => say('Only folders can be added: drop a folder or press Choose folder. ZIPs and single files are not taken.')
  // Opens a folder handle for editing in place (from Choose folder or a drop) and reads it like any other folder.
  const openFolderHandle = async (dir: Dir) => {
    setZipBusy(`Reading ${dir.name}…`)
    try { await addFiles(await readDir(dir), dir.name, dir) } catch { say(`${dir.name} could not be read`); setZipBusy('') }
  }
  // A drop. In Chrome and Edge a dropped folder comes with a handle to the real folder, so it is edited in place
  // like a chosen one. Permission to save is asked for at the drop (if the browser won't ask yet, Generate asks). The handles must be asked for before the
  // drop event ends. Dropped ZIPs and loose files are not taken.
  const onDrop = (data: DataTransfer) => {
    type HandleItem = DataTransferItem & { getAsFileSystemHandle?(): Promise<FileSystemHandle | null> }
    const items = [...data.items].filter(i => i.kind === 'file') as HandleItem[]
    if (!inPlaceOk || !items.length || !items.every(i => typeof i.getAsFileSystemHandle === 'function')) { void addDropped(data); return }
    const handles = items.map(i => i.getAsFileSystemHandle!().catch(() => null))
    void (async () => {
      const all = await Promise.all(handles)
      const dirs = all.filter(h => h?.kind === 'directory') as Dir[]
      // Permission to save is asked for now, while you're adding them, so Generate can just write. Folders inside
      // one allowed before share its permission, so Chrome asks once at most (or never, after "Allow on every visit").
      const { out, asked } = await grantFor(dirs)
      for (const d of dirs) await openFolderHandle(out.get(d) ?? d)
      if (dirs.length < all.length) onlyFolders()
      else if (asked > 1) say(`Chrome asks Allow once per folder. Drop the one folder that holds all ${dirs.length} and it asks just once.`)
    })()
  }
  // Drops in browsers that can't edit files: folders are read and come back as a ZIP download.
  const addDropped = async (data: DataTransfer) => {
    const entries = [...data.items].map(i => i.kind === 'file' ? i.webkitGetAsEntry?.() : null).filter(Boolean) as FileSystemEntry[]
    const folders = entries.filter(e => e.isDirectory)
    if (folders.length < entries.length || !entries.length) onlyFolders()
    for (const f of folders) {
      const list = await readEntry(f)
      await addFiles(list.map(x => ({ path: x.path, file: x.file })), f.name)
    }
  }
  // Choose folder: where the browser can edit files, asks for the folder with permission to edit it, so the
  // metadata is saved straight into it. Elsewhere it is the classic folder upload with a ZIP download.
  const chooseFolder = async () => {
    const picker = (window as PickerWindow).showDirectoryPicker
    if (!inPlaceOk || !picker) { folderInput.current?.click(); return }
    let dir: Dir
    try { dir = await picker.call(window, { mode: 'readwrite', id: 'bappi-asm' }) } catch { return } // closed or refused
    await rememberRoot(dir)
    await openFolderHandle(dir)
  }
  const addFolderInput = (files: FileList) => {
    const list = [...files].map(f => ({ path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name, file: f }))
    const root = list[0]?.path.split('/')[0] || 'Folder'
    void addFiles(list, root)
  }

  const call = useCallback(async (item: Item, mode: 'all' | 'title' | 'keywords') => {
    const image = item.image ?? await prepare(item.file)
    if (!item.image) update(item.id, { image })
    // When the AI is busy or over its per-minute limit, wait and try again (longer each time) instead of
    // failing. The item shows a countdown note meanwhile. A used-up daily limit stops the whole run.
    for (let wait = 0; ; wait++) {
      // A dropped connection or a server that timed out (no JSON answer) is treated like a busy AI: wait, try again.
      const res = await fetch('/api/tools/adobe-metadata', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filename: nameOf(item), image, mime: 'image/jpeg', mode, hint, size: item.bundle?.comment ?? '', folder: item.bundle?.folder ?? '', file: item.bundle?.ait ? baseName(item.bundle.ait) : item.file.name, aiMade, aiLast, avoid: wordList(avoid), imageHash: itemsRef.current.find(i => i.id === item.id)?.hash ?? item.hash, reuse: false, currentTitle: item.title, currentKeywords: item.keywords }) })
        .catch(() => new Response('{}', { status: 599 }))
      const body = await res.json().catch(() => ({}))
      if (body.code === 'daily_quota') { stop.current = true; throw new Error(body.error) }
      const retryable = res.status === 429 || res.status === 503 || (!body.error && res.status >= 500)
      if (retryable && wait < 8 && !stop.current) {
        const secs = Math.min(90, Number(body.retryAfter) || 10 * (wait + 1)) + wait * 5
        for (let left = secs; left > 0 && !stop.current; left--) { update(item.id, { note: `AI is busy, trying again in ${left}s (attempt ${wait + 2})` }); await new Promise(r => setTimeout(r, 1000)) }
        update(item.id, { note: undefined }); continue
      }
      update(item.id, { note: undefined })
      if (!res.ok) throw new Error(body.error ?? 'The AI did not answer in time. Press Retry failed to try again.')
      return body as { title?: string; keywords?: string[]; templateType?: string; category?: number; reused?: boolean }
    }
  }, [hint, aiMade, aiLast, avoid, reuse])

  const markUnsaved = (ids: string[]) => itemsRef.current.filter(i => ids.includes(i.id) && !i.error && needsSave(i)).forEach(i => update(i.id, { error: 'Not saved in your folder: permission was not given. Press Generate and choose Allow.' }))
  const run = async (ids?: string[]) => {
    if (running) return
    const queue = itemsRef.current.filter(i => ids ? ids.includes(i.id) : i.status === 'pending' || i.status === 'failed').map(i => i.id)
    const unsaved = itemsRef.current.filter(needsSave).map(i => i.id)
    if (!queue.length && !unsaved.length) return
    // Folders opened for editing in place: write access is asked for now, while the click still counts as the user's own action.
    const canWrite = await askWrite(itemsRef.current.filter(i => queue.includes(i.id) || unsaved.includes(i.id)))
    setFinished(null)
    if (!queue.length) { await saveItems(unsaved); markUnsaved(unsaved); setFinished({ ids: unsaved, stopped: false }); return }
    stop.current = false; setRunning(true)
    queue.forEach(id => update(id, { status: 'pending', error: undefined }))
    let next = 0, ok = 0, bad = 0
    const lane = async () => {
      while (!stop.current && next < queue.length) {
        const id = queue[next++]
        const item = itemsRef.current.find(i => i.id === id)
        if (!item || item.status === 'processing') continue
        update(id, { status: 'processing', busy: 'all' })
        try {
          const r = await call(item, 'all')
          ok++; update(id, { status: 'done', busy: '', title: r.title ?? '', keywords: tidyKeywords(r.keywords ?? []), templateType: r.templateType ?? '', category: r.category, reused: r.reused ? 'server' : undefined, manual: false })
          if (canWrite) void saveItems([id])
        } catch (e) { bad++; update(id, { status: 'failed', busy: '', error: e instanceof Error ? e.message : 'Failed' }) }
      }
    }
    await Promise.all(Array.from({ length: Math.min(config?.concurrency ?? 3, queue.length) }, lane))
    if (canWrite && unsaved.length) void saveItems(unsaved)
    await saves.current
    setRunning(false)
    if (ok) track(TOOL, 'complete', ok)
    if (bad) track(TOOL, 'fail', bad)
    markUnsaved([...queue, ...unsaved]); setFinished({ ids: [...queue, ...unsaved], stopped: stop.current })
    setHistory(null)
    void loadConfig()
  }
  const regenerate = async (item: Item, mode: 'all' | 'title' | 'keywords') => {
    update(item.id, { busy: mode, error: undefined })
    try {
      const r = await call(item, mode)
      update(item.id, { busy: '', status: 'done', reused: undefined, manual: false, ...(mode !== 'keywords' && r.title ? { title: r.title } : {}), ...(mode !== 'title' && r.keywords ? { keywords: tidyKeywords(r.keywords) } : {}), ...(r.templateType ? { templateType: r.templateType } : {}), ...(r.category ? { category: r.category } : {}) })
      say(mode === 'title' ? 'New title ready' : mode === 'keywords' ? 'New keywords ready' : 'New metadata ready')
      void saveItems([item.id])
    } catch (e) { update(item.id, { busy: '', error: e instanceof Error ? e.message : 'Failed' }); say('That didn’t work') }
  }
  const remove = (id: string) => setItems(c => { const gone = c.find(i => i.id === id); if (gone) URL.revokeObjectURL(gone.thumb); return c.filter(i => i.id !== id) })
  const clear = () => { if (running) return; items.forEach(i => URL.revokeObjectURL(i.thumb)); setItems([]) }

  const ready = items.filter(i => i.status === 'done')
  const chosen = ready.filter(i => i.selected)
  const exportRows = (chosen.length ? chosen : ready).map(i => ({ ...i, keywords: uniqueKeywords(i.keywords).slice(0, MAX_KW) }))
  const stamp = new Date().toISOString().slice(0, 10)
  // Adobe Stock's own CSV layout (Contributor portal > Upload CSV): Filename, Title, Keywords, Category, Releases.
  const csvText = () => ['Filename,Title,Keywords,Category,Releases', ...exportRows.map(i => [nameOf(i), i.title, i.keywords.join(', '), i.category ? String(i.category) : '', ''].map(csvCell).join(','))].join('\r\n')
  const exportCsv = () => download(`BAPPI-AdobeStock-${stamp}.csv`, csvText(), 'text/csv;charset=utf-8')
  const exportJson = () => download(`BAPPI-AdobeStock-Metadata-${stamp}.json`, JSON.stringify(exportRows.map(i => ({ filename: nameOf(i), title: i.title, keywords: i.keywords, category: i.category ?? null, categoryName: categoryName(i.category) || null, ...(i.bundle ? { comments: i.bundle.comment } : {}) })), null, 2), 'application/json')
  const exportTxt = () => download(`BAPPI-AdobeStock-Metadata-${stamp}.txt`, exportRows.map(i => `${nameOf(i)}\nTitle: ${i.title}\nKeywords: ${i.keywords.join(', ')}${i.category ? `\nCategory: ${i.category} ${categoryName(i.category)}` : ''}${i.bundle?.comment ? `\nComments: ${i.bundle.comment}` : ''}`).join('\n\n'), 'text/plain;charset=utf-8')

  const bundles = exportRows.filter(i => i.bundle)
  // Downloads are only for templates that can't be saved into their own folder (Firefox and Safari).
  const needsDownload = items.some(i => !i.bundle || !folders.current.has(i.bundle.zipId))
  const inPlace = bundles.filter(i => folders.current.has(i.bundle!.zipId))
  const groupBySource = (list: Item[]) => {
    const byZip = new Map<string, Item[]>()
    for (const i of list) byZip.set(i.bundle!.zipId, [...(byZip.get(i.bundle!.zipId) ?? []), i])
    return byZip
  }
  const tagJpeg = (bytes: Uint8Array, it: Item, comment: string, stats: Stats) => { try { return writeJpegMeta(bytes, uniqueKeywords(it.keywords).slice(0, MAX_KW), comment) } catch { stats.jpgFailed++; return null } }
  // Writes one source's templates: JPGs get Tags, Rating and Comments, the template file gets its title and
  // keywords and is renamed to the title, and missing or wrong-size Thumbnail.jpg / Preview1.jpg are made.
  // emit sends each file to its destination. In place, only files that belong to a template are touched, and
  // the item's paths are updated so a second save finds the renamed and newly made files.
  const writeSource = async (src: { zip: JSZip; name: string }, list: Item[], emit: Emit, stats: Stats, onDisk: boolean, fresh?: (path: string) => Promise<Uint8Array>) => {
    const byPath = new Map<string, Item>()
    for (const i of list) { i.bundle!.images.forEach(p => byPath.set(p, i)); if (i.bundle!.ait) byPath.set(i.bundle!.ait, i) }
    // On disk, files of templates from the same folder that aren't being saved now (not generated or not
    // selected) are never touched, so they can't pick up another template's keywords.
    const zipId = list[0]?.bundle?.zipId
    const others = new Set(onDisk ? itemsRef.current.filter(i => i.bundle?.zipId === zipId && !list.some(l => l.id === i.id)).flatMap(i => [...i.bundle!.images, ...(i.bundle!.ait ? [i.bundle!.ait] : [])]) : [])
    const changes = new Map<string, Partial<Bundle>>()
    const change = (it: Item, c: Partial<Bundle>) => changes.set(it.id, { ...changes.get(it.id), ...c })
    const entries = Object.values(src.zip.files).filter(e => !e.dir && !/(^|\/)(__MACOSX|\.)/.test(e.name))
    for (const [n, entry] of entries.entries()) {
      setZipBusy(`${onDisk ? 'Saving' : 'Writing'} ${src.name}: ${n + 1} of ${entries.length}`)
      // A JPG not linked to a template still belongs to the template in its folder (or a parent folder).
      // On disk it is matched against every template of the folder, so one being saved alone never takes another's JPGs.
      const owner = byPath.get(entry.name) ?? (/\.jpe?g$/i.test(entry.name) ? (onDisk ? itemsRef.current.filter(i => i.bundle?.zipId === zipId) : list).filter(i => !i.bundle!.dir || entry.name.startsWith(i.bundle!.dir + '/')).sort((a, b) => b.bundle!.dir.length - a.bundle!.dir.length)[0] : undefined)
      const it = owner && list.find(l => l.id === owner.id)
      if (onDisk && (!it || others.has(entry.name))) continue // the rest of the folder is left exactly as it is
      let bytes: Uint8Array = fresh ? await fresh(entry.name) : await entry.async('uint8array')
      let changed = false
      if (it) {
        const b = it.bundle!
        const kind = entry.name === b.thumbPath ? 'thumbnail' : entry.name === b.prevPath ? 'preview' : null
        if (kind && makeImages && !sizeOk(kind === 'thumbnail' ? b.thumb : b.prev, kind)) {
          bytes = await adobeJpeg(new Blob([bytes as BlobPart]), kind); changed = true; stats.made++
          change(it, kind === 'thumbnail' ? { thumb: jpegSize(bytes) } : { prev: jpegSize(bytes) })
        }
        if (/\.jpe?g$/i.test(entry.name)) { const tagged = tagJpeg(bytes, it, b.comment, stats); if (tagged) { bytes = tagged; changed = true } }
        if (entry.name === b.ait) {
          const to = entry.name.slice(0, entry.name.lastIndexOf('/') + 1) + aitName(it)
          const next = writeTemplateMeta(bytes, it.title, it.keywords, entry.name)
          if (next) bytes = next.bytes; else stats.aitSkipped++
          const saved = await emit({ from: entry.name, to, bytes, date: entry.date, changed: !!next || to !== entry.name, template: true })
          change(it, { ...(onDisk ? { ait: saved } : {}), written: `${onDisk ? 'Saved in your folder' : 'Saved'} as ${baseName(saved)}${next ? `, with the title${next.keywords ? ` and ${next.keywords} keywords` : ''} inside` : ''}` })
          continue
        }
      }
      // Any other JPG in a download: its old tags are still removed, so nothing from before ends up in the ZIP.
      else if (/\.jpe?g$/i.test(entry.name)) { try { bytes = writeJpegMeta(bytes, [], ''); changed = true } catch { stats.jpgFailed++ } }
      await emit({ from: entry.name, to: entry.name, bytes, date: entry.date, changed })
    }
    // Thumbnail.jpg / Preview1.jpg the folder didn't have: made from the preview image, next to the template.
    if (makeImages) for (const it of list) {
      const b = it.bundle!, dir = b.dir ? b.dir + '/' : ''
      for (const kind of ['thumbnail', 'preview'] as const) {
        if (kind === 'thumbnail' ? b.thumbPath : b.prevPath) continue
        const to = dir + ADOBE[kind].name
        // On disk, a file whose name differs only in capitals (thumbnail.jpg) is the same file on Windows: never overwrite it.
        if (onDisk && entries.some(e => e.name.toLowerCase() === to.toLowerCase())) continue
        setZipBusy(`Making ${ADOBE[kind].name} for ${b.folder}…`)
        const made = await adobeJpeg(it.file, kind)
        const saved = await emit({ from: null, to, bytes: tagJpeg(made, it, b.comment, stats) ?? made, changed: true })
        stats.made++
        if (onDisk) change(it, kind === 'thumbnail' ? { thumbPath: saved, thumb: jpegSize(made) } : { prevPath: saved, prev: jpegSize(made) })
      }
    }
    patchItems(cur => cur.map(i => {
      const c = changes.get(i.id)
      if (!c || !i.bundle) return i
      const added = [c.thumbPath, c.prevPath].filter((p): p is string => !!p && !i.bundle!.images.includes(p))
      return { ...i, bundle: { ...i.bundle, ...c, images: [...i.bundle.images, ...added] } }
    }))
  }
  const summary = (stats: Stats) => [stats.made ? `${stats.made} Adobe image${stats.made === 1 ? '' : 's'} made` : '',
    stats.aitSkipped ? `${stats.aitSkipped} template file kept exactly as it was (only renamed): metadata could not be written inside safely` : '',
    stats.jpgFailed ? `${stats.jpgFailed} JPG could not be written` : ''].filter(Boolean)

  // One ZIP with just the files: everything uploaded goes in side by side, each keeping only its own folders.
  // No extra wrapper folders, no CSV and no Adobe upload ZIPs are added.
  // JPGs get Tags, a 5-star Rating and Comments (what Windows shows in Properties > Details, plus XMP for Adobe),
  // and no Title or Subject. Each template file is renamed to its title, with the title and keywords inside.
  const exportZip = async () => {
    const singles = exportRows.filter(i => !i.bundle)
    const stats: Stats = { aitSkipped: 0, jpgFailed: 0, made: 0, files: 0 }
    try {
      const { default: JSZipLib } = await import('jszip')
      const out = new JSZipLib()
      // Two uploads can hold a file with the same path; the second becomes "name (2).ext" instead of replacing it.
      const taken = new Set<string>()
      const put = (path: string, bytes: Uint8Array, date?: Date) => {
        const dot = path.lastIndexOf('.'), slash = path.lastIndexOf('/')
        const [stem, ext] = dot > slash ? [path.slice(0, dot), path.slice(dot)] : [path, '']
        let p = path, k = 2
        while (taken.has(p.toLowerCase())) p = `${stem} (${k++})${ext}`
        taken.add(p.toLowerCase())
        out.file(p, bytes, date ? { date } : undefined)
        return p
      }
      // Several folders dropped side by side keep a folder of their own in the ZIP, so their Preview1.jpg files don't mix.
      const groups = [...groupBySource(bundles)], tops = new Set<string>()
      for (const [zipId, list] of groups) {
        const src = zips.current.get(zipId)
        if (!src) continue
        let top = ''
        if (groups.length > 1 && src.zip.file(/^[^/]+$/).length) {
          const name = safeName(src.name.replace(/\.zip$/i, '')) || 'Folder'
          top = name
          for (let k = 2; tops.has(top.toLowerCase()); k++) top = `${name} (${k})`
          tops.add(top.toLowerCase())
        }
        const emit: Emit = async ({ to, bytes, date }) => put(top ? `${top}/${to}` : to, bytes, date)
        await writeSource(src, list, emit, stats, false)
      }
      for (const i of singles) {
        let bytes: Uint8Array = new Uint8Array(await i.file.arrayBuffer())
        if (/\.jpe?g$/i.test(i.file.name) || i.file.type === 'image/jpeg') bytes = tagJpeg(bytes, i, '', stats) ?? bytes
        put(i.file.name, bytes, new Date(i.file.lastModified))
      }
      setZipBusy('Packing the ZIP…')
      const blob = await out.generateAsync({ type: 'blob', compression: 'STORE' })
      downloadBlob(`BAPPI-AdobeStock-${stamp}.zip`, blob)
      track(TOOL, 'complete', exportRows.length)
      say([`ZIP ready: ${exportRows.length} item${exportRows.length === 1 ? '' : 's'}`, ...summary(stats)].join(' · '))
    } catch { say('The ZIP could not be built. Try fewer folders at a time.') }
    finally { setZipBusy('') }
  }

  // Saving into a folder: the same metadata as the ZIP, written straight into the files of each folder opened
  // with Choose folder or dropped as a folder. It happens on its own: each template is saved as soon as its
  // metadata is ready (Generate, or a regenerate), and Generate also saves finished ones not saved yet, such as
  // reused results or your edits. Only the template file, its JPGs and new Thumbnail / Preview images are
  // written; a renamed template replaces the old file. Nothing is downloaded.
  const sigOf = (i: Item) => JSON.stringify([i.title, uniqueKeywords(i.keywords).slice(0, MAX_KW), i.bundle?.comment ?? '', i.category ?? null])
  const needsSave = (i: Item) => i.status === 'done' && i.selected && !!i.title.trim() && !!i.bundle && folders.current.has(i.bundle.zipId) && i.savedSig !== sigOf(i)
  // Edit permission for the folders you chose or dropped that don't have it yet. Generate never opens a folder
  // chooser: only the folders you gave are written, each asked for with the browser's Allow at most once. A
  // folder you refuse is skipped and the others are still saved.
  const askWrite = async (list: Item[]) => {
    const ids = [...new Set(list.filter(i => i.bundle && folders.current.has(i.bundle.zipId)).map(i => i.bundle!.zipId))]
    const need: string[] = []
    for (const id of ids) if (!await hasWrite(folders.current.get(id)!)) need.push(id)
    // One Allow per separate folder at most: folders inside a remembered or given folder share its permission.
    const { out } = await grantFor(need.map(id => folders.current.get(id)!))
    const refused: string[] = []
    for (const id of need) {
      const dir = folders.current.get(id)!, h = out.get(dir)
      if (h) folders.current.set(id, h)
      else refused.push(dir.name)
    }
    if (refused.length) say(`No permission to change files in ${refused.join(', ')}, so nothing is saved there. Press Generate to try again.`)
    return refused.length < ids.length || !ids.length
  }
  // Saves run one at a time, so two templates of the same folder never write at once.
  const saves = useRef<Promise<void>>(Promise.resolve())
  const saveItems = (ids: string[]) => {
    saves.current = saves.current.then(async () => {
      const list = itemsRef.current.filter(i => ids.includes(i.id) && needsSave(i)).map(i => ({ ...i, keywords: uniqueKeywords(i.keywords).slice(0, MAX_KW) }))
      for (const [zipId, group] of groupBySource(list)) {
        const src = zips.current.get(zipId), root = folders.current.get(zipId)
        if (!src || !root) continue
        // No prompt here: write access was given on the Generate click or by Choose folder.
        if (!await hasWrite(root)) { say(`No permission to change files in ${root.name} yet. Press Generate to allow it.`); continue }
        const stats: Stats = { aitSkipped: 0, jpgFailed: 0, made: 0, files: 0 }
        const emit: Emit = async ({ from, to, bytes, changed, template }) => {
          if (!changed) return from ?? to
          let path = to
          if (template && from && to !== from) {
            // A rename that only changes capitals is the same file on Windows: keep the old name. Otherwise
            // never replace a different file that already has the new name.
            if (to.toLowerCase() === from.toLowerCase()) path = from
            else {
              const dot = to.lastIndexOf('.'), slash = to.lastIndexOf('/')
              const [stem, ext] = dot > slash ? [to.slice(0, dot), to.slice(dot)] : [to, '']
              for (let k = 2; await fileExists(root, path); k++) path = `${stem} (${k})${ext}`
            }
          }
          await writeFile(root, path, bytes)
          stats.files++
          src.zip.file(path, bytes)
          if (from && path !== from) { await removeFile(root, from); src.zip.remove(from) }
          return path
        }
        try {
          await writeSource(src, group, emit, stats, true, path => readFresh(root, path))
          group.forEach(i => update(i.id, { savedSig: sigOf(i), error: undefined }))
          const problems = summary(stats).filter(t => !/made$/.test(t))
          if (problems.length) say(problems.join(' · '))
        } catch (e) {
          group.forEach(i => update(i.id, { error: `Not saved into your folder${e instanceof Error && e.message ? `: ${e.message}` : ''}` }))
        } finally { setZipBusy('') }
      }
    })
    return saves.current
  }

  // Adobe Stock's rules for each item. bad = Adobe refuses it, warn = should be fixed, info = handled at export.
  type Check = { level: 'bad' | 'warn' | 'info'; text: string }
  const checksOf = (i: Item): Check[] => {
    const out: Check[] = []
    const b = i.bundle
    if (b) {
      if (!b.ait) out.push({ level: 'warn', text: 'No template file (.ait, .psdt or .indt) in this folder' })
      else if (!ADOBE.formats.test(b.ait)) out.push({ level: 'bad', text: `Adobe Stock only accepts .ait, .psdt or .indt. Save ${baseName(b.ait)} as a template` })
      if (b.damaged) out.push({ level: 'bad', text: `${baseName(b.ait ?? '')} looks damaged and may not open in InDesign: use your original or backup copy. It will not be written to` })
      if (b.fileMb && b.fileMb > ADOBE.maxFileMb) out.push({ level: 'bad', text: `Template file is ${Math.round(b.fileMb)} MB; the limit is ${ADOBE.maxFileMb} MB` })
      if (b.ait && !b.comment) out.push({ level: 'warn', text: 'Size and page count not found: type them in Comments' })
      else if (b.pagesUnsure && b.comment === b.autoComment) out.push({ level: 'warn', text: 'The page count could not be read for certain: check it in Size & pages' })
      else if (b.ait && !/\d+\s*(pages?|options?)\b/i.test(b.comment)) out.push({ level: 'warn', text: 'Page count not found in the file: add it after the size, e.g. "210 x 297 mm, 20 Pages"' })
      for (const kind of ['thumbnail', 'preview'] as const) {
        const d = kind === 'thumbnail' ? b.thumb : b.prev, r = ADOBE[kind]
        const want = kind === 'thumbnail' ? `${ADOBE.thumbnail.w} x ${ADOBE.thumbnail.h} px` : `${ADOBE.preview.w} px wide, ${ADOBE.preview.minH}–${ADOBE.preview.maxH} px tall`
        if (sizeOk(d, kind)) continue
        const problem = d ? `${r.name} is ${d[0]} x ${d[1]} px` : `${r.name} is missing`
        out.push(makeImages ? { level: 'info', text: `${problem}: a ${want} one is made for you` } : { level: 'warn', text: `${problem} (Adobe asks for ${want}, exact name)` })
      }
    }
    if (i.status === 'done') {
      if (!i.title.trim()) out.push({ level: 'bad', text: 'Title is empty' })
      else if (i.title.length > ADOBE.titleMax) out.push({ level: 'bad', text: `Title is over ${ADOBE.titleMax} characters` })
      else if (i.title.length > ADOBE.titleIdeal) out.push({ level: 'warn', text: `Title is ${i.title.length} characters; Adobe advises under ${ADOBE.titleIdeal}` })
      const brand = findBrand(i.title) ?? i.keywords.map(k => findBrand(k)).find(Boolean)
      if (brand) out.push({ level: 'bad', text: `Brand name “${brand}” is not allowed` })
      if (i.keywords.length < 10) out.push({ level: 'warn', text: `Only ${i.keywords.length} keywords; add more relevant ones (up to ${MAX_KW})` })
    }
    return out
  }
  const needsWork = (i: Item) => i.status === 'failed' || checksOf(i).some(c => c.level !== 'info')

  // ---- Manual work: write metadata yourself, save it, and edit many items at once.
  const writeManually = (item: Item) => update(item.id, { status: 'done', manual: true, selected: true, error: undefined, title: item.title, keywords: item.keywords })
  const saveToHistory = async (item: Item) => {
    const res = await fetch('/api/tools/adobe-metadata/history', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filename: nameOf(item), imageHash: item.hash, title: item.title, keywords: item.keywords, category: item.category ?? null, templateType: item.templateType }) })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) { say(body.error ?? 'That didn’t save'); return }
    say(body.updated ? 'Updated in My history' : 'Saved to My history'); setHistory(null)
  }
  const targetsOf = () => { const sel = items.filter(i => i.status === 'done' && i.selected); return sel.length ? sel : items.filter(i => i.status === 'done') }
  const applyBulk = (kind: 'add' | 'remove' | 'replace') => {
    const ids = new Set(targetsOf().map(i => i.id))
    const add = wordList(bulk.add), remove = wordList(bulk.remove), from = bulk.find.trim().toLowerCase(), to = bulk.replace.trim().toLowerCase()
    if ((kind === 'add' && !add.length) || (kind === 'remove' && !remove.length) || (kind === 'replace' && !from)) return
    setItems(c => c.map(i => {
      if (!ids.has(i.id)) return i
      let k = i.keywords
      const ai = k.includes(AI_TAGS[1])
      if (kind === 'add') k = addKeywords(k, add, MAX_KW).keywords
      if (kind === 'remove') k = k.filter(w => !remove.includes(w))
      if (kind === 'replace') k = k.flatMap(w => w !== from ? [w] : ai && AI_TAGS.includes(to) ? [] : cleanKeywords([to], false, 99))
      const title = kind === 'replace' && from ? i.title.replace(new RegExp(`\\b${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), m => to && m[0] === m[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to).replace(/\s+/g, ' ').trim() : i.title
      return { ...i, keywords: uniqueKeywords(k).slice(0, MAX_KW), title }
    }))
    say(`${ids.size} ✓`)
  }
  const saveEdit = async () => {
    if (!editing) return
    const keywords = tidyKeywords(editing.keywords.split(/[,\n;]+/))
    const res = await fetch('/api/tools/adobe-metadata/history', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: editing.id, title: editing.title, keywords, category: editing.category }) })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) { say(body.error ?? 'That didn’t save'); return }
    setHistory(h => (h ?? []).map(x => x.id === editing.id ? { ...x, title: editing.title.trim(), keywords, category: editing.category } : x)); setEditing(null); say('Saved')
  }
  // Two designs in one batch with the same title, or nearly the same keywords, look like duplicates to
  // Adobe Stock reviewers: point them out.
  const dupOf = (item: Item) => {
    if (item.status !== 'done') return null
    for (const o of items) {
      if (o.id === item.id || o.status !== 'done') continue
      const name = o.bundle?.folder ?? o.file.name
      if (item.title && o.title.trim().toLowerCase() === item.title.trim().toLowerCase()) return `${t('dupTitle')} ${name}`
      if (item.keywords.length >= 10 && overlap(item.keywords, o.keywords) >= 0.85) return `${t('dupKw')} ${name}`
    }
    return null
  }

  const loadHistory = () => { setTab('history'); if (!history) fetch('/api/tools/adobe-metadata/history').then(r => r.json()).then(d => setHistory(d.items ?? [])).catch(() => setHistory([])) }
  const deleteSaved = async (id: number | 'all') => {
    if (id === 'all' && !window.confirm('Delete all of your saved metadata?')) return
    await fetch(`/api/tools/adobe-metadata/history?id=${id}`, { method: 'DELETE' })
    setHistory(h => id === 'all' ? [] : (h ?? []).filter(x => x.id !== id)); say('Deleted')
  }

  const c = { total: items.length, done: ready.length, working: items.filter(i => i.status === 'processing').length, waiting: items.filter(i => i.status === 'pending').length, failed: items.filter(i => i.status === 'failed').length }
  // What is wrong with a template after Generate: null when it is done (and saved, where it can be saved).
  const troubleOf = (i: Item) => i.status === 'failed' ? i.error || 'The AI gave no answer.' : i.status === 'pending' ? 'Not generated: stopped before its turn.' : i.status === 'done' && needsSave(i) ? i.error || 'Not saved in your folder yet.' : null
  const goTo = (id: string) => { setFinished(null); setFilter('all'); setTimeout(() => document.getElementById(`md-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60) }
  const pct = c.total ? Math.round(((c.done + c.failed) / c.total) * 100) : 0

  const unsavedCount = items.filter(needsSave).length
  // Generate does it all: the AI for templates not done yet, and saving into the folder for finished ones not saved yet.
  const toRun = items.filter(i => i.status === 'pending' || i.status === 'failed' || needsSave(i)).length
  const step = !items.length ? 1 : ready.length && !running && !(c.waiting + c.failed) ? 3 : 2
  const q = query.trim().toLowerCase()
  const shown = (history ?? []).filter(h => !q || h.title.toLowerCase().includes(q) || h.filename.toLowerCase().includes(q) || h.keywords.some(k => k.includes(q)) || h.templateType.toLowerCase().includes(q))
  const attention = items.filter(needsWork).length
  const waitingAll = items.filter(i => i.status !== 'done').length
  const visible = items.filter(i => filter === 'all' ? true : filter === 'attention' ? needsWork(i) : filter === 'ready' ? i.status === 'done' : i.status !== 'done')
  const presetNames = Object.keys(presets)
  const toggleKw = (id: string) => setOpenKw(cur => { const next = new Set(cur); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const pickers = <>
    <input ref={folderInput} type="file" multiple hidden {...{ webkitdirectory: '', directory: '' }} onChange={e => { if (e.target.files?.length) addFolderInput(e.target.files); e.target.value = '' }} />
  </>
  const dropZone = (big: boolean) => <div className={`md2-drop${big ? ' big' : ''}${dragging ? ' over' : ''}`} onDragOver={e => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={e => { e.preventDefault(); setDragging(false); onDrop(e.dataTransfer) }}>
    <span className="md2-drop-icon"><UploadCloud size={big ? 26 : 20} aria-hidden="true" /></span>
    <strong title={`Any layout works: one folder per template, folders inside folders, or many templates with their previews in one folder. Up to ${config?.maxBatch ?? 200} items.`}>{big ? 'Drop your folders' : 'Drop more'}</strong>
    <span className="md2-drop-btns">
      <button type="button" className={big ? 'btn primary' : 'md2-btn'} onClick={() => void chooseFolder()}><FolderOpen size={big ? 17 : 14} /> Choose folder</button>
    </span>
    {!inPlaceOk && <small className="md2-drop-note">Use Chrome or Edge on a computer to save straight into your files.</small>}
  </div>
  const sw = (on: boolean, set: (v: boolean) => void, label: string, hint?: string, sub = false) =>
    <label className={`md2-switch${sub ? ' sub' : ''}`}><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} /><i aria-hidden="true" /><span>{label}{hint && <small>{hint}</small>}</span></label>

  // The same box stays on top all the time: a big drop area before anything is added, a slim one after.
  const start = tab === 'work' && !items.length
  const fields = <>
    <label className="md2-field"><span>Note for the AI <small>optional</small></span><input type="text" value={hint} onChange={e => setHint(e.target.value)} maxLength={300} placeholder="e.g. real estate agency" title={t('noteHint')} /></label>
    <label className="md2-field"><span>Never use these words</span><input type="text" value={avoid} onChange={e => setAvoid(e.target.value)} maxLength={600} placeholder="free, cheap, vintage" title={t('avoidHint')} /></label>
  </>
  const switches = <>
    {sw(aiMade, setAiMade, 'Made with AI')}
    {sw(makeImages, setMakeImages, 'Make thumbnails')}
  </>
  const presetBox = <div className="md2-presets">
    <span>Presets</span>
    <div className="md-presets">{presetNames.length ? presetNames.map(n => <span key={n} className="md-preset"><button onClick={() => applyPreset(n)}>{n}</button><button className="md-chip-x" onClick={() => deletePreset(n)} aria-label={`Delete ${n}`}><X size={12} /></button></span>) : <em>None yet</em>}</div>
    <div className="md2-inline"><input value={presetName} onChange={e => setPresetName(e.target.value.slice(0, 40))} onKeyDown={e => { if (e.key === 'Enter') savePreset() }} placeholder="Name these settings" aria-label="Preset name" /><button className="md2-btn" onClick={savePreset} disabled={!presetName.trim()}><Save size={13} /> Save</button></div>
  </div>
  const rules = <>
    <ul className="md2-rules">
      <li><b>Template</b><span>.ait, .psdt or .indt · max {ADOBE.maxFileMb} MB</span></li>
      <li><b>{ADOBE.thumbnail.name}</b><span>{ADOBE.thumbnail.w} x {ADOBE.thumbnail.h} px</span></li>
      <li><b>{ADOBE.preview.name}</b><span>{ADOBE.preview.w} px wide · {ADOBE.preview.minH}–{ADOBE.preview.maxH} px tall</span></li>
      <li><b>Title</b><span>under {ADOBE.titleIdeal} characters, no brands</span></li>
      <li><b>Keywords</b><span>up to {MAX_KW}, one word each</span></li>
    </ul>
    <p>JPGs get Tags, a 5-star rating and Comments (size and pages). The template file is renamed to its title.</p>
  </>

  return <main className="home">
    <div className="home-wrap tool-page md md2">
      <header className="md2-head start"><h1>Adobe Stock Metadata</h1></header>

      {signedOut && <div className="alert md-alert" role="status"><LogIn size={17} aria-hidden="true" /><div><strong>Sign in to generate with AI</strong></div><Link className="btn primary sm" href={`/login?next=${encodeURIComponent('/metadata')}`}><LogIn size={14} /> Sign in</Link></div>}
      {config && !config.configured && <div className="alert md-alert" role="alert"><AlertTriangle size={17} aria-hidden="true" /><div><strong>AI isn’t set up yet</strong><p>{config.isAdmin ? 'Add an API key for Claude, OpenAI or Gemini to start generating.' : 'Ask the admin to connect an AI provider. You can add templates now and write metadata by hand.'}</p></div>{config.isAdmin && <Link className="btn primary sm" href="/admin/ai"><Settings2 size={14} /> AI settings</Link>}</div>}

      {pickers}
      <section className="md3-box">
        {tab === 'work' && dropZone(start)}
        <div className={`md3-foot${tab === 'work' ? '' : ' alone'}`}>
          <button type="button" className={`md2-btn${showSettings ? ' on' : ''}`} aria-expanded={showSettings} onClick={() => setShowSettings(v => !v)}><SlidersHorizontal size={15} /> Settings</button>
          {tab === 'work'
            ? <button type="button" className="md2-btn" onClick={loadHistory}><History size={15} /> History</button>
            : <button type="button" className="md2-btn on" onClick={() => setTab('work')}><ArrowLeft size={15} /> Back</button>}
          <div className="md3-switches">{switches}</div>
        </div>
        {showSettings && <div className="md3-settings">
          <div>{fields}{aiMade && sw(aiLast, setAiLast, 'Put AI tags last')}</div>
          <div>{presetBox}</div>
          <div>{rules}</div>
        </div>}
      </section>

      {tab === 'history' ? <section className="md2-card md2-history">
        <div className="md2-hbar"><span className="md2-count">{history ? `${q ? `${shown.length} of ` : ''}${history.length} saved` : 'Loading…'}</span>
          <div className="md-hsearch"><Search size={14} aria-hidden="true" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder={t('search')} aria-label={t('search')} /></div>
          {!!history?.length && <button className="md2-btn danger" onClick={() => deleteSaved('all')}><Trash2 size={14} /> {t('delAll')}</button>}</div>
        {!history ? <p className="none"><Loader2 className="spin" size={16} /> Loading…</p> : !history.length ? <p className="none">Nothing saved yet. Generated metadata appears here.</p>
          : !shown.length ? <p className="none">Nothing matches “{query}”.</p>
          : <div className="md-hlist">{shown.map(h => <article key={h.id} className="md-hitem">
            <div className="md-hmeta"><strong title={h.filename}>{h.filename}</strong><span>{new Date(h.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })}</span></div>
            <div className="md-htags">{h.templateType && <span className="lp-tag">{h.templateType}</span>}{h.category && <span className="lp-tag">{h.category}. {categoryName(h.category)}</span>}</div>
            {editing?.id === h.id ? <div className="md-hedit">
              <input value={editing.title} onChange={e => setEditing({ ...editing, title: e.target.value.slice(0, 200) })} aria-label="Title" />
              <textarea value={editing.keywords} onChange={e => setEditing({ ...editing, keywords: e.target.value })} rows={4} aria-label="Keywords" />
              <div className="adm-actions"><button className="tl-copy primary" onClick={saveEdit}><Save size={13} /> {t('saveBtn')}</button><button className="tl-copy" onClick={() => setEditing(null)}>{t('cancel')}</button></div>
            </div> : <>
              <p className="md-htitle">{h.title}</p>
              <p className="md-hkw">{h.keywords.join(', ')}</p>
              <div className="adm-actions"><button className="tl-copy" onClick={() => copy(h.title, 'Title')}><Copy size={13} /> Title</button><button className="tl-copy" onClick={() => copy(h.keywords.join(', '), 'Keywords')}><Copy size={13} /> Keywords</button><button className="tl-copy" onClick={() => setEditing({ id: h.id, title: h.title, keywords: h.keywords.join(', '), category: h.category })}><Pencil size={13} /> {t('edit')}</button><button className="tl-copy" onClick={() => deleteSaved(h.id)}><Trash2 size={13} /> {t('del')}</button></div>
            </>}
          </article>)}</div>}
      </section> : !start && <section className="md2-main">
            <div className="md2-bar">
              <div className="md2-progress">
                <p>{running ? <><Loader2 className="spin" size={14} /> Generating {c.done + c.failed} of {c.total}</> : step === 3 ? <><CheckCircle2 size={14} className="ok" /> {inPlace.length ? (unsavedCount ? `All ${c.done} ready · ${unsavedCount} not saved into the folder yet` : `All ${c.done} saved in your folder`) : `All ${c.done} ready to download`}</> : <>{c.total} template{c.total === 1 ? '' : 's'} · {c.done} ready{c.failed ? ` · ${c.failed} failed` : ''}</>}
                  {config?.usedToday !== undefined && <span className="md2-used" title={config.isAdmin ? 'Everyone, today (Bangladesh time)' : 'You, today'}><Gauge size={13} /> {config.usedToday} AI today</span>}</p>
                <div className="md2-track"><i style={{ width: `${pct}%` }} /></div>
              </div>
              <div className="md2-actions">
                {running ? <button className="btn ghost" onClick={() => { stop.current = true }}><X size={15} /> Stop</button>
                  : toRun > 0 && signedOut ? <Link className="btn primary" href={`/login?next=${encodeURIComponent('/metadata')}`}><LogIn size={15} /> Sign in to generate</Link>
                  : toRun > 0 && <button className="btn primary" disabled={!!zipBusy || (c.waiting + c.failed > 0 && !config?.configured)} onClick={() => void run()} title={items.some(i => i.bundle && folders.current.has(i.bundle.zipId)) ? 'Writes the metadata straight into your files as each one is ready' : undefined}><Sparkles size={15} /> Generate {toRun}</button>}
                {c.failed > 0 && !running && <button className="btn ghost" onClick={() => run(items.filter(i => i.status === 'failed').map(i => i.id))}><RotateCcw size={15} /> Retry failed</button>}
                {needsDownload && ready.length > 0 && <button className={`btn ${step === 3 && !inPlace.length && !unsavedCount ? 'primary' : 'ghost'}`} disabled={!exportRows.length || !!zipBusy || running} onClick={exportZip} title="One ZIP with all your files, metadata written in">{zipBusy && !running ? <Loader2 className="spin" size={15} /> : <FolderArchive size={15} />} Download ZIP</button>}
                {needsDownload && <details className="md-menu md2-menu">
                  <summary className={`btn ghost${!ready.length ? ' disabled' : ''}`} onClick={e => { if (!ready.length) e.preventDefault() }} title="More downloads"><Download size={15} /> <ChevronDown size={14} /></summary>
                  <div onClick={e => (e.currentTarget.parentElement as HTMLDetailsElement).open = false}>
                    <button onClick={exportCsv}><b>Adobe Stock CSV</b><span>Filename, Title, Keywords, Category</span></button>
                    <button onClick={exportJson}><b>JSON</b><span>Everything, with comments</span></button>
                    <button onClick={exportTxt}><b>TXT</b><span>Easy to read and copy</span></button>
                  </div>
                </details>}
                <button className="btn ghost" disabled={running} onClick={clear} title="Remove everything" aria-label="Remove everything"><Trash2 size={15} /></button>
              </div>
            </div>
            {zipBusy && <p className="md2-busy"><Loader2 className="spin" size={13} /> {zipBusy}</p>}

            <div className="md2-filters">
              <div className="md2-seg" role="tablist" aria-label="Show">
                {([['all', 'All', items.length], ['attention', 'Needs attention', attention], ['ready', 'Ready', ready.length], ['waiting', 'Not generated', waitingAll]] as const).map(([k, label, n]) =>
                  <button key={k} role="tab" aria-selected={filter === k} className={`${filter === k ? 'on' : ''}${k === 'attention' && n ? ' warn' : ''}`} onClick={() => setFilter(k)}>{label} <em>{n}</em></button>)}
              </div>
              <div className="md2-filter-right">
                <label className="tl-check"><input type="checkbox" checked={ready.length > 0 && ready.every(i => i.selected)} onChange={e => setItems(cur => cur.map(i => i.status === 'done' ? { ...i, selected: e.target.checked } : i))} disabled={!ready.length} /> Select all ready{ready.length > 0 && ` (${chosen.length || ready.length})`}</label>
                <button className={`md2-btn${showBulk ? ' on' : ''}`} onClick={() => setShowBulk(v => !v)} disabled={!ready.length}><Wrench size={13} /> Edit many</button>
              </div>
            </div>
            {showBulk && ready.length > 0 && <section className="md-bulk md2-bulk">
              <div><span>{t('addKw')}</span><div className="md2-inline"><input value={bulk.add} onChange={e => setBulk({ ...bulk, add: e.target.value })} placeholder="editable, template" /><button className="md2-btn" onClick={() => applyBulk('add')}><Plus size={13} /> Apply</button></div></div>
              <div><span>{t('removeKw')}</span><div className="md2-inline"><input value={bulk.remove} onChange={e => setBulk({ ...bulk, remove: e.target.value })} placeholder="modern" /><button className="md2-btn" onClick={() => applyBulk('remove')}><X size={13} /> Apply</button></div></div>
              <div><span>Find → replace with</span><div className="md2-inline"><input value={bulk.find} onChange={e => setBulk({ ...bulk, find: e.target.value })} placeholder="flyer" /><input value={bulk.replace} onChange={e => setBulk({ ...bulk, replace: e.target.value })} placeholder="leaflet" /><button className="md2-btn" onClick={() => applyBulk('replace')}><Replace size={13} /> Apply</button></div></div>
            </section>}

            <div className="md2-list">
              {!visible.length && <p className="md2-none">Nothing here. {filter === 'attention' ? 'Every template meets the Adobe Stock rules.' : ''}</p>}
              {visible.map(item => {
                const dup = dupOf(item), checks = checksOf(item), issues = checks.filter(x => x.level !== 'info'), open = openKw.has(item.id)
                const b = item.bundle, ext = b?.ait ? b.ait.split('.').pop()!.toUpperCase() : ''
                return <article key={item.id} id={`md-${item.id}`} className={`md2-item ${item.status}${!running && item.status === 'done' && item.error && needsSave(item) ? ' unsaved' : ''}${item.selected && item.status === 'done' ? ' sel' : ''}`}>
                  <div className="md2-thumb">
                    <img src={item.thumb} alt="" />
                    {item.status === 'done' && <input type="checkbox" className="md2-select" checked={item.selected} onChange={e => update(item.id, { selected: e.target.checked })} aria-label={`Select ${b?.folder ?? item.file.name}`} />}
                    <span className={`md2-status ${item.status}`}>{item.status === 'processing' ? <><Loader2 className="spin" size={12} /> Working</> : item.status === 'done' ? <><CheckCircle2 size={12} /> Ready</> : item.status === 'failed' ? <><XCircle size={12} /> Failed</> : 'Waiting'}</span>
                  </div>
                  <div className="md2-body">
                    <div className="md2-top">
                      <div className="md2-name">
                        <strong title={b ? [b.ait ? aitName(item) : null, ...b.images.map(p => baseName(p))].filter(Boolean).join('\n') : item.file.name}>{b ? <FolderArchive size={14} aria-hidden="true" /> : <FileImage size={14} aria-hidden="true" />} {b?.folder ?? item.file.name}</strong>
                        {ext && <span className={`md2-pill${ADOBE.formats.test(b!.ait!) ? '' : ' bad'}`}>{ext}</span>}
                        {item.templateType && <span className="md2-pill soft">{item.templateType}</span>}
                        {item.status === 'done' && (item.manual ? <span className="md2-pill soft"><Pencil size={11} /> By hand</span> : item.reused ? <span className="md2-pill soft"><History size={11} /> {item.reused === 'server' ? 'From history' : 'Restored'}</span> : null)}
                      </div>
                      <div className="md2-tools">
                        {item.status === 'done' && <>
                          <button className="md2-icon" disabled={!!item.busy || !config?.configured} onClick={() => regenerate(item, 'all')} title="Regenerate title and keywords" aria-label="Regenerate title and keywords">{item.busy === 'all' ? <Loader2 className="spin" size={15} /> : <Sparkles size={15} />}</button>
                          <button className="md2-icon" onClick={() => saveToHistory(item)} title="Save to My history" aria-label="Save to My history"><Save size={15} /></button>
                        </>}
                        {!running && item.status !== 'processing' && <button className="md2-icon" onClick={() => remove(item.id)} title="Remove" aria-label="Remove"><X size={15} /></button>}
                      </div>
                    </div>

                    {item.error && <p className="md-error">{item.error}</p>}
                    {item.note && <p className="md-note"><Loader2 className="spin" size={13} /> {item.note}</p>}
                    {dup && <p className="md2-flag"><AlertTriangle size={13} /> {dup}</p>}

                    {b && <div className="md2-facts">
                      <label><span>Size & pages</span><input value={b.comment} onChange={e => update(item.id, { bundle: { ...b, comment: e.target.value.slice(0, 200) } })} placeholder="e.g. 1080 x 1920 px, 16 Pages" aria-label="Size and pages (Comments)" /></label>
                      <em className={!b.comment || !/\d+\s*(pages?|options?)\b/i.test(b.comment) ? 'warn' : ''}>{!b.ait ? 'No template file' : !b.comment ? 'Not found in the file, please type it' : b.comment === b.autoComment ? (/\d+\s*(pages?|options?)\b/i.test(b.comment) ? 'Read from the file' : 'Size read from the file, please add the page count') : 'Typed by you'}</em>
                    </div>}

                    {(item.status === 'pending' || item.status === 'failed') && !item.title && <div className="md2-wait"><Sparkles size={15} /> <span>Waiting for the AI</span><button className="md2-btn" onClick={() => writeManually(item)}><Pencil size={13} /> Write it myself</button></div>}
                    {item.status === 'processing' && <div className="md-skel"><span className="skel" /><span className="skel" /></div>}

                    {(item.status === 'done' || (item.status === 'failed' && item.title)) && <>
                      <div className="md2-field-row">
                        <div className="md2-label"><span>Title</span><em className={item.title.length > ADOBE.titleIdeal || findBrand(item.title) ? 'warn' : ''}>{findBrand(item.title) ? `Remove “${findBrand(item.title)}”` : `${item.title.length}/${ADOBE.titleIdeal}`}</em></div>
                        <div className="md2-titlebox"><input value={item.title} onChange={e => update(item.id, { title: e.target.value.slice(0, 200) })} placeholder={item.manual ? 'Write a title' : ''} aria-label="Title" />
                          <button className="md2-icon" onClick={() => copy(item.title, 'Title')} title="Copy title" aria-label="Copy title"><Copy size={14} /></button>
                          <button className="md2-icon" disabled={!!item.busy || !config?.configured} onClick={() => regenerate(item, 'title')} title="New title" aria-label="New title">{item.busy === 'title' ? <Loader2 className="spin" size={14} /> : <RefreshCw size={14} />}</button>
                        </div>
                      </div>
                      <div className="md2-field-row">
                        <div className="md2-label"><span>Keywords</span><em>{item.keywords.length}/{MAX_KW}</em>
                          <span className="md2-label-tools">
                            <button className="md2-link" onClick={() => copy(item.keywords.join(', '), 'Keywords')}><Copy size={12} /> Copy</button>
                            <button className="md2-link" disabled={!!item.busy || !config?.configured} onClick={() => regenerate(item, 'keywords')}>{item.busy === 'keywords' ? <Loader2 className="spin" size={12} /> : <RefreshCw size={12} />} New</button>
                            <button className="md2-link strong" onClick={() => toggleKw(item.id)} aria-expanded={open}>{open ? 'Done' : <><Pencil size={12} /> Edit</>}</button>
                          </span>
                        </div>
                        {open ? <KeywordEditor keywords={item.keywords} onChange={k => update(item.id, { keywords: k.slice(0, MAX_KW) })} />
                          : <button className="md2-kwpreview" onClick={() => toggleKw(item.id)} title="Edit keywords">
                            {item.keywords.length ? item.keywords.slice(0, 14).map((k, n) => <span key={k} className={n < 10 ? 'pri' : ''}>{k}</span>) : <em>No keywords yet: click to add</em>}
                            {item.keywords.length > 14 && <em>+{item.keywords.length - 14} more</em>}
                          </button>}
                      </div>
                    </>}

                    {(item.status === 'done' || b) && (issues.length || checks.length
                      ? <ul className="md2-checks">{checks.map((x, n) => <li key={n} className={x.level}>{x.level === 'info' ? <Wand2 size={12} aria-hidden="true" /> : <AlertTriangle size={12} aria-hidden="true" />} {x.text}</li>)}</ul>
                      : item.status === 'done' && <p className="md2-ok"><ShieldCheck size={13} /> Meets the Adobe Stock rules</p>)}
                    {b?.written && <p className="md-written"><Check size={13} /> {b.written}</p>}
                  </div>
                </article>
              })}
            </div>
      </section>}
      {finished && !running && <Finished items={items.filter(i => finished.ids.includes(i.id))} stopped={finished.stopped} troubleOf={troubleOf} onClose={() => setFinished(null)} onRetry={() => void run()} onShow={goTo} inFolder={!needsDownload} />}
      {toast && <div className="md-toast" role="status"><Check size={15} /> {toast}</div>}
    </div>
  </main>
}

// The popup when Generate ends: how many are done, and every template that isn't, in red with the reason.
function Finished({ items, stopped, troubleOf, onClose, onRetry, onShow, inFolder }: { items: Item[]; stopped: boolean; troubleOf: (i: Item) => string | null; onClose: () => void; onRetry: () => void; onShow: (id: string) => void; inFolder: boolean }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!box.current?.open) box.current?.showModal() }, [])
  const wrong = items.flatMap(i => { const why = troubleOf(i); return why ? [{ i, why }] : [] })
  const good = items.length - wrong.length
  if (!items.length) return null
  return <dialog ref={box} className="md-fin" aria-labelledby="md-fin-title" onClose={onClose} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <div>
      <span className={`md-fin-ic${wrong.length ? good ? ' some' : ' none' : ''}`}>{wrong.length ? <AlertTriangle size={30} aria-hidden="true" /> : <CheckCircle2 size={32} aria-hidden="true" />}</span>
      <h2 id="md-fin-title">{stopped ? 'Generation stopped' : wrong.length && wrong.every(w => w.i.status === 'done') ? 'Generated, but not saved' : wrong.length ? good ? 'Generation completed, with problems' : 'Generation did not work' : 'Generation completed'}</h2>
      <p>{good} of {items.length} {inFolder ? 'saved in your folder' : 'ready to download'}{wrong.length ? <>, <b>{wrong.length} not done</b></> : ''}</p>
      {wrong.length > 0 && <ul>{wrong.map(({ i, why }) => <li key={i.id}><button onClick={() => onShow(i.id)}><img src={i.thumb} alt="" /><span><strong>{i.bundle?.folder ?? i.file.name}</strong>{why}</span></button></li>)}</ul>}
      <div className="md-fin-go">{wrong.length > 0 && <button className="btn primary" onClick={onRetry}><RotateCcw size={16} aria-hidden="true" /> Try {wrong.length === 1 ? 'it' : `these ${wrong.length}`} again</button>}<button className={`btn ${wrong.length ? 'ghost' : 'primary'}`} onClick={onClose}>{wrong.length ? 'Close' : 'OK'}</button></div>
    </div>
  </dialog>
}

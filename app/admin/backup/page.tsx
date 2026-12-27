'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { CheckCircle2 } from '@/components/icons/CheckCircle2'
import { ChevronDown } from '@/components/icons/ChevronDown'
import { Cloud } from '@/components/icons/Cloud'
import { Download } from '@/components/icons/Download'
import { ExternalLink } from '@/components/icons/ExternalLink'
import { FolderOpen } from '@/components/icons/FolderOpen'
import { HardDriveDownload } from '@/components/icons/HardDriveDownload'
import { Loader2 } from 'lucide-react'
import { MonitorCheck } from '@/components/icons/MonitorCheck'
import { XCircle } from '@/components/icons/XCircle'
import './backup.css'

// Admin → Backup (super admin). One click saves all data and the live code into a folder on this PC, replacing the
// previous "LATEST" files. The folder is chosen once and remembered in this browser. No AI is involved.
type Dir = FileSystemDirectoryHandle
type PermDir = Dir & { queryPermission?(o: { mode: 'readwrite' }): Promise<PermissionState>; requestPermission?(o: { mode: 'readwrite' }): Promise<PermissionState> }
type PickerWindow = Window & { showDirectoryPicker?(o?: { mode?: 'readwrite'; id?: string }): Promise<Dir> }
type Cloudy = { path: string; size: number }
type Step = { text: string; state: 'run' | 'ok' | 'bad' }

const API = '/api/admin/backup'
// The private store on Vercel that holds the online copies.
const STORE = 'https://vercel.com/shahadat-hossains-projects-7d622de1/~/stores/blob/store_LYWoK79eqKiaNQml/manage-blobs'
const size = (b: number) => b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`
const when = (d: Date) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Dhaka' }).format(d)
const cloudTime = (path: string) => new Date(path.slice(3, 27).replace(/T(\d\d)-(\d\d)-(\d\d)/, 'T$1:$2:$3'))

function store<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return new Promise(resolve => {
    try {
      const open = indexedDB.open('bappi-backup', 1)
      open.onupgradeneeded = () => open.result.createObjectStore('kv')
      open.onerror = () => resolve(undefined)
      open.onsuccess = () => {
        const tx = open.result.transaction('kv', mode), req = fn(tx.objectStore('kv'))
        tx.oncomplete = () => { open.result.close(); resolve(req.result) }
        tx.onerror = () => resolve(undefined)
      }
    } catch { resolve(undefined) }
  })
}
// Downloads one file and checks its SHA-256, so a broken download never replaces a good backup.
async function fetchWhole(url: string) {
  const r = await fetch(url, { cache: 'no-store' })
  if (!r.ok) throw new Error((await r.json().catch(() => ({})) as { error?: string }).error ?? `The server answered ${r.status}.`)
  const bytes = await r.arrayBuffer()
  const sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('')
  if (sha !== r.headers.get('x-content-sha256')) throw new Error('The download was not complete. Try again.')
  return { bytes, rows: Number(r.headers.get('x-rows') ?? 0) }
}
// The browser writes to a temporary copy and swaps it in at the end: the old file stays until the new one is whole.
async function write(root: Dir, folder: string, name: string, data: ArrayBuffer | string) {
  const dir = folder ? await root.getDirectoryHandle(folder, { create: true }) : root
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable()
  try { await w.write(data); await w.close() } catch (e) { await w.abort().catch(() => {}); throw e }
}
const download = (name: string, bytes: ArrayBuffer) => {
  const url = URL.createObjectURL(new Blob([bytes])), a = document.createElement('a')
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export default function BackupPage() {
  const [ok, setOk] = useState<boolean | undefined>(undefined)
  const [dir, setDir] = useState<Dir | null>(null)
  const [canPick, setCanPick] = useState(true)
  const [cloud, setCloud] = useState<Cloudy[]>([])
  const [pcAt, setPcAt] = useState<string | null>(null)
  const [steps, setSteps] = useState<Step[]>([])
  const [busy, setBusy] = useState(false)
  const [last, setLast] = useState('')

  const load = async () => {
    const r = await fetch(`${API}?list=1`).catch(() => null)
    if (!r?.ok) { setOk(false); return }
    setCloud((await r.json()).backups ?? []); setOk(true)
    const i = await fetch(`${API}?info=1`).then(x => x.json()).catch(() => null)
    if (i) setPcAt(i.pcAt)
  }
  useEffect(() => {
    void load()
    setCanPick(typeof (window as PickerWindow).showDirectoryPicker === 'function')
    void store<Dir>('readonly', s => s.get('dir')).then(d => { if (d) setDir(d) })
    try { setLast(localStorage.getItem('bappi-backup-last') ?? '') } catch {}
  }, [])

  const choose = async () => {
    try {
      const d = await (window as PickerWindow).showDirectoryPicker!({ mode: 'readwrite', id: 'bappi-backup' })
      await store('readwrite', s => s.put(d, 'dir')); setDir(d)
      return d
    } catch { return null } // closed
  }
  const run = async () => {
    let root = dir as PermDir | null
    if (canPick) {
      if (!root) root = await choose()
      if (!root) return
      if (root.queryPermission && await root.queryPermission({ mode: 'readwrite' }) !== 'granted' && await root.requestPermission?.({ mode: 'readwrite' }) !== 'granted') { setSteps([{ text: 'No permission for that folder, so nothing was saved.', state: 'bad' }]); return }
    }
    setBusy(true)
    const list: Step[] = []
    const step = async (text: string, work: () => Promise<string>) => {
      list.push({ text, state: 'run' }); setSteps([...list])
      try { list[list.length - 1] = { text: await work(), state: 'ok' } } catch (e) { list[list.length - 1] = { text: `${text}: ${e instanceof Error ? e.message : 'failed'}`, state: 'bad' } }
      setSteps([...list])
    }
    let rows = 0
    await step('All data', async () => {
      const f = await fetchWhole(API); rows = f.rows
      if (root) await write(root, 'data', 'bappi-data-LATEST.json', f.bytes); else download('bappi-data-LATEST.json', f.bytes)
      return `All data: ${f.rows.toLocaleString('en-US')} rows, ${size(f.bytes.byteLength)}`
    })
    await step('Site code', async () => {
      const f = await fetchWhole(`${API}?code=1`)
      if (root) await write(root, 'code', 'bappi-site-code-LATEST.zip', f.bytes); else download('bappi-site-code-LATEST.zip', f.bytes)
      return `Site code: ${size(f.bytes.byteLength)}`
    })
    await step('Online copy', async () => {
      const r = await fetch(API, { method: 'POST' })
      if (!r.ok) throw new Error('could not be made')
      return 'Online copy'
    })
    if (list.every(s => s.state === 'ok')) {
      const now = when(new Date())
      if (root) await write(root, '', 'BACKUP-STATUS.txt', `Last backup: ${now}\r\nSaved by: Admin panel button\r\nResult: OK, ${rows} rows\r\n`).catch(() => {})
      setLast(now); try { localStorage.setItem('bappi-backup-last', now) } catch {}
    }
    setBusy(false); void load()
  }

  if (ok === undefined) return <main className="home"><div className="home-wrap"><p className="admin-empty"><Loader2 className="spin" size={18} /> Loading…</p></div></main>
  if (!ok) return <main className="home"><div className="home-wrap"><div className="admin-gate"><h1>Super admin only</h1><p>Only the super admin can take backups.</p><Link className="btn primary" href="/">Home</Link></div></div></main>
  const bad = steps.some(s => s.state === 'bad')
  return <main className="home">
    <div className="home-wrap bk">
      <header className="tu-head"><h1>Backup</h1></header>
      <section className="tu-box bk-box">
        <span className="tu-icon"><HardDriveDownload aria-hidden="true" /></span>
        <button className="btn primary bk-go" disabled={busy} onClick={() => void run()}>{busy ? <Loader2 className="spin" size={18} /> : <HardDriveDownload size={18} />} {busy ? 'Saving…' : 'Backup now'}</button>
        {canPick
          ? dir ? <p className="bk-dir"><FolderOpen size={15} aria-hidden="true" /> <b>{dir.name}</b> <button disabled={busy} onClick={() => void choose()}>Change</button></p> : <p className="bk-dir">The first time, choose the folder <b>BAPPI.ONLINE FULL SITE CODE</b>.</p>
          : <p className="bk-dir">This browser downloads the files. In Chrome or Edge on a computer they go straight into your folder.</p>}
        {steps.length > 0 && <ul className="bk-steps" role="status">{steps.map((s, i) => <li key={i} className={s.state}>{s.state === 'run' ? <Loader2 className="spin" size={16} /> : s.state === 'ok' ? <CheckCircle2 size={16} /> : <XCircle size={16} />} {s.text}</li>)}
          {!busy && !bad && <li className="done">Saved. The old files were replaced.</li>}</ul>}
      </section>
      <section className="bk-cards">
        <div><MonitorCheck size={18} aria-hidden="true" /><span>This button</span><strong>{last || 'Not yet'}</strong></div>
        <div className={pcAt && Date.now() - Date.parse(pcAt) < 2 * 86400000 ? '' : 'warn'}><HardDriveDownload size={18} aria-hidden="true" /><span>PC automatic, every 10 minutes</span><strong>{pcAt ? when(new Date(pcAt)) : 'Not set up yet'}</strong></div>
        <div><Cloud size={18} aria-hidden="true" /><span>Online, every hour</span><strong>{cloud[0] ? when(cloudTime(cloud[0].path)) : 'None yet'}</strong>
          <span className="bk-where">Saved in Vercel Blob, <b>bappi-backups</b></span>
          <a className="btn ghost sm" href={STORE} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden="true" /> Open the backups</a></div>
      </section>
      {cloud.length > 0 && <details className="md3-help bk-list"><summary><Cloud size={18} aria-hidden="true" /> Online copies ({cloud.length}) <ChevronDown size={18} aria-hidden="true" /></summary>
        <ul>{cloud.slice(0, 60).map(b => <li key={b.path}><span>{when(cloudTime(b.path))}</span><em>{size(b.size)}</em><a className="btn ghost sm" href={`${API}?file=${encodeURIComponent(b.path)}`} download><Download size={14} aria-hidden="true" /> Download</a></li>)}</ul></details>}
    </div>
  </main>
}

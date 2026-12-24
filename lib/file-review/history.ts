import type { Issue, Options, TemplateFacts } from './types'

// Finished checks are kept in two places: this browser holds the whole check (pictures and red marks), so a refresh
// loses nothing, and the account holds the list of problems, so the next check of the same template can say what was
// fixed, on any computer.
export type SavedIssue = Pick<Issue, 'id' | 'group' | 'level' | 'title' | 'detail'>
export type Report = { run: string; name: string; ext: string; output: Options['output']; fails: number; warns: number; issues: SavedIssue[]; thumb: string; at: string }
export const nameOf = (key: string) => key.replace(/\.zip$/i, '').trim().toLowerCase()

// ---------- What changed since the last check ----------
const kindOf = (id: string) => id.replace(/-\d+$/, '')
export type Change = { fixed: SavedIssue[]; added: number; left: number }
export function compare(before: SavedIssue[], now: Issue[], f: TemplateFacts): Change {
  const real = <T extends { level: string }>(l: T[]) => l.filter(i => i.level !== 'info')
  // A part that was not checked this time can't count as fixed.
  const noLogos = /Logo check skipped/.test(f.doc?.note ?? '') || !f.doc
  const seen = (i: SavedIssue) => !(noLogos && i.group === 'ipasset') && !(i.group === 'metadata' && !now.some(n => n.group === 'metadata')) && (!!f.doc && !f.error || /^(thumb|preview)-|^(extras|folder)$/.test(i.id))
  const old = real(before), cur = real(now)
  const kinds = new Set([...old, ...cur].map(i => kindOf(i.id)))
  const fixed: SavedIssue[] = []
  let added = 0
  for (const k of kinds) {
    const a = old.filter(i => kindOf(i.id) === k), b = cur.filter(i => kindOf(i.id) === k)
    if (a.length > b.length) {
      const gone = [...a.filter(i => !b.some(n => n.title === i.title && n.detail === i.detail)), ...a].filter((i, n, l) => l.indexOf(i) === n)
      fixed.push(...gone.slice(0, a.length - b.length).filter(seen))
    } else added += b.length - a.length
  }
  return { fixed, added, left: cur.length - added }
}

// ---------- The whole check, in this browser ----------
export type LocalItem = { id: string; run: string; user: number; facts: TemplateFacts; opts: Options; ticks: Record<string, boolean>; pics: Record<string, Blob>; at: number }
const open = () => new Promise<IDBDatabase>((ok, bad) => {
  const r = indexedDB.open('bappi-file-review', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' })
  r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error)
})
async function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const db = await open()
    try { return await new Promise<T>((ok, bad) => { const t = db.transaction('items', mode), q = run(t.objectStore('items')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => bad(t.error) }) } finally { db.close() }
  } catch { return null } // private windows and full disks: the page simply works without it
}
const urlsIn = (f: TemplateFacts) => [f.thumb?.url, f.preview?.url, ...(f.doc?.pages ?? []).flatMap(p => [p.url, p.urlAll]), ...(f.doc?.objectImages ?? []).map(o => o.url)].filter((u): u is string => !!u && u.startsWith('blob:'))
export async function keepLocal(i: Omit<LocalItem, 'pics' | 'at'>) {
  const pics: Record<string, Blob> = {}
  await Promise.all([...new Set(urlsIn(i.facts))].map(async u => { try { pics[u] = await fetch(u).then(r => r.blob()) } catch { /* shown without this picture */ } }))
  await store('readwrite', s => s.put({ ...i, pics, at: Date.now() }))
}
export const dropLocal = (id: string) => store('readwrite', s => s.delete(id))
const WEEK2 = 14 * 864e5
export async function readLocal(user: number): Promise<LocalItem[]> {
  const all = (await store<LocalItem[]>('readonly', s => s.getAll()) ?? [])
  const mine = all.filter(i => i.user === user).sort((a, b) => a.at - b.at)
  const old = new Set([...all.filter(i => Date.now() - i.at > WEEK2), ...mine.slice(0, -40)])
  for (const i of old) void dropLocal(i.id)
  return mine.filter(i => !old.has(i)).map(i => {
    const map = new Map(Object.entries(i.pics).map(([u, b]) => [u, URL.createObjectURL(b)]))
    const to = (u?: string) => u ? map.get(u) ?? '' : ''
    const f = i.facts
    return { ...i, facts: { ...f, thumb: f.thumb && { ...f.thumb, url: to(f.thumb.url) }, preview: f.preview && { ...f.preview, url: to(f.preview.url) },
      doc: f.doc && { ...f.doc, pages: f.doc.pages.map(p => ({ ...p, url: to(p.url), ...(p.urlAll ? { urlAll: to(p.urlAll) || undefined } : {}) })), objectImages: f.doc.objectImages?.map(o => ({ ...o, url: to(o.url) })) } } }
  })
}

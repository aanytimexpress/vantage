// What this device remembers of ALPHA 12, so chats open at once: the server's answers exactly as they came, with
// every message still encrypted. Only the keys in keystore.ts open them. "Lock on this device" removes all of it.
import type { RawMessage } from './client'

const DB = 'bappi-messages-cache'
let opened: Promise<IDBDatabase> | null = null
function db() {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => { req.result.createObjectStore('kv'); req.result.createObjectStore('msgs') }
    req.onsuccess = () => { req.result.onversionchange = () => { req.result.close(); opened = null }; resolve(req.result) }
    req.onerror = () => reject(req.error)
  })
  opened.catch(() => { opened = null })
  return opened
}
// Remembering is a convenience: without it (private window, full disk) everything still works, only slower.
async function tx<T>(store: 'kv' | 'msgs', mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  try {
    const t = (await db()).transaction(store, mode), req = fn(t.objectStore(store))
    return await new Promise((resolve, reject) => { t.oncomplete = () => resolve(req ? req.result : undefined); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error) })
  } catch { return undefined }
}
export const recall = <T>(key: string) => tx<T>('kv', 'readonly', s => s.get(key) as IDBRequest<T>)
export const remember = (key: string, value: unknown) => tx('kv', 'readwrite', s => { s.put(value, key) })

const range = (me: number, conv: string, from = 0, to = Number.MAX_SAFE_INTEGER) => IDBKeyRange.bound([me, conv, from], [me, conv, to])
export const saveMessages = (me: number, conv: string, list: RawMessage[]) => list.length ? tx('msgs', 'readwrite', s => { for (const m of list) s.put(m, [me, conv, m.id]) }) : Promise.resolve(undefined)
export const dropMessages = (me: number, conv: string) => tx('msgs', 'readwrite', s => { s.delete(range(me, conv)) })
// The newest `n` remembered messages before `before`, oldest first.
export async function lastMessages(me: number, conv: string, n: number, before = Number.MAX_SAFE_INTEGER): Promise<RawMessage[]> {
  try {
    const t = (await db()).transaction('msgs', 'readonly'), out: RawMessage[] = []
    return await new Promise((resolve, reject) => {
      const req = t.objectStore('msgs').openCursor(range(me, conv, 0, before - 1), 'prev')
      req.onsuccess = () => { const c = req.result; if (!c || out.length >= n) return resolve(out.reverse()); out.push(c.value as RawMessage); c.continue() }
      req.onerror = () => reject(req.error)
    })
  } catch { return [] }
}
export async function forgetAll() { await tx('kv', 'readwrite', s => { s.clear() }); await tx('msgs', 'readwrite', s => { s.clear() }) }

// This device's Messages keys, kept in IndexedDB as non-extractable CryptoKeys: scripts on this page can use them
// but can't read them out, and they never leave the browser. "Lock on this device" removes them.
import type { Identity } from './crypto'

type Stored = { fp: string; ecdh: CryptoKey; ecdsa: CryptoKey }
const DB = 'bappi-messages', STORE = 'keys'

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, mode)
    const req = fn(tx.objectStore(STORE))
    tx.oncomplete = () => { d.close(); resolve(req.result) }
    tx.onerror = () => { d.close(); reject(tx.error) }
  })
}

export async function loadDeviceKeys(userId: number): Promise<{ fp: string; identity: Identity } | null> {
  try {
    const s = await run<Stored | undefined>('readonly', st => st.get(userId) as IDBRequest<Stored | undefined>)
    return s ? { fp: s.fp, identity: { ecdh: s.ecdh, ecdsa: s.ecdsa } } : null
  } catch { return null }
}
export async function saveDeviceKeys(userId: number, fp: string, identity: Identity) {
  await run('readwrite', st => st.put({ fp, ecdh: identity.ecdh, ecdsa: identity.ecdsa } satisfies Stored, userId))
}
export async function forgetDeviceKeys(userId: number) {
  await run('readwrite', st => st.delete(userId))
}

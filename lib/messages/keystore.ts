// This device's Messages keys, kept in IndexedDB as non-extractable CryptoKeys: scripts on this page can use them
// but can't read them out, and they never leave the browser. "Lock on this device" removes them.
import type { Identity } from './crypto'
import { forgetAll } from './store'

// `raw` holds the private keys sealed with a non-extractable key of this device, so unlock methods (passkey,
// 4-digit key, recovery key) can be added later on this device without asking for another one.
type Stored = { fp: string; ecdh: CryptoKey; ecdsa: CryptoKey; box?: CryptoKey; raw?: { iv: Uint8Array; ct: ArrayBuffer } }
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
export async function saveDeviceKeys(userId: number, fp: string, identity: Identity, priv?: { ecdh: JsonWebKey; ecdsa: JsonWebKey }) {
  let box: CryptoKey | undefined, raw: Stored['raw']
  if (priv) {
    box = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    const iv = crypto.getRandomValues(new Uint8Array(12))
    raw = { iv, ct: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, box, new TextEncoder().encode(JSON.stringify(priv))) }
  }
  await run('readwrite', st => st.put({ fp, ecdh: identity.ecdh, ecdsa: identity.ecdsa, box, raw } satisfies Stored, userId))
}
export async function loadDevicePriv(userId: number): Promise<{ ecdh: JsonWebKey; ecdsa: JsonWebKey } | null> {
  try {
    const s = await run<Stored | undefined>('readonly', st => st.get(userId) as IDBRequest<Stored | undefined>)
    if (!s?.box || !s.raw) return null
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: s.raw.iv as BufferSource }, s.box, s.raw.ct)))
  } catch { return null }
}
export async function forgetDeviceKeys(userId: number) {
  await forgetAll()
  await run('readwrite', st => st.delete(userId))
}

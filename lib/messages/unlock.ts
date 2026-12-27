'use client'
// Ways to open your ALPHA 12 keys on a device, without a long Chat PIN:
// 1. Passkey (fingerprint, face, Windows Hello, phone lock): the passkey's PRF output makes the key that opens the
//    backup. Nothing that opens it is stored anywhere but the passkey itself.
// 2. 4-digit key: the backup is locked with the 4 digits plus a random "server share" that the server hands back only
//    after the right digits (10 wrong tries in a row turn the 4-digit key off). Weaker than a passkey: someone with full
//    access to the server and its database could try all 10,000 numbers.
// 3. Recovery key (24 letters and numbers, shown once) for when the others aren't at hand.
// Old Chat PIN backups (v1) still open, so nobody who set one is locked out.
import { fromB64, toB64, type Backup } from './crypto'

const subtle = () => globalThis.crypto.subtle
const enc = new TextEncoder(), dec = new TextDecoder()
const random = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n))
type Priv = { ecdh: JsonWebKey; ecdsa: JsonWebKey }

export type Entry = { kind: 'passkey'; id: string; salt: string; iv: string; ct: string } | { kind: 'recovery'; salt: string; iv: string; ct: string }
export type BackupV2 = { v: 2; entries: Entry[] }
export type AnyBackup = Backup | BackupV2

const b64url = (b: Uint8Array) => toB64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromB64url = (s: string) => fromB64(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='))

async function hkdfKey(material: Uint8Array, salt: Uint8Array, info: string) {
  const base = await subtle().importKey('raw', material as BufferSource, 'HKDF', false, ['deriveKey'])
  return subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: enc.encode(info) }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
async function sealPriv(key: CryptoKey, priv: Priv) {
  const iv = random(12)
  return { iv: toB64(iv), ct: toB64(await subtle().encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, enc.encode(JSON.stringify(priv)))) }
}
async function openPriv(key: CryptoKey, iv: string, ct: string): Promise<Priv> {
  return JSON.parse(dec.decode(await subtle().decrypt({ name: 'AES-GCM', iv: fromB64(iv) as BufferSource }, key, fromB64(ct) as BufferSource)))
}

// ---------- passkeys ----------
export const passkeysPossible = () => typeof window !== 'undefined' && 'PublicKeyCredential' in window && !!navigator.credentials
const rpId = () => location.hostname.endsWith('bappi.online') ? 'bappi.online' : location.hostname

export class NoPrf extends Error { constructor() { super('This device can’t use a fingerprint or face for chat keys.') } }

type PrfResults = { prf?: { enabled?: boolean; results?: { first?: ArrayBuffer } } }
async function prfFromGet(ids: { id: string; salt: string }[]) {
  const evalBy: Record<string, { first: BufferSource }> = {}
  for (const e of ids) evalBy[e.id] = { first: fromB64(e.salt) as BufferSource }
  const cred = await navigator.credentials.get({
    publicKey: {
      challenge: random(32), rpId: rpId(), userVerification: 'required', timeout: 120_000,
      allowCredentials: ids.map(e => ({ type: 'public-key' as const, id: fromB64url(e.id) as BufferSource })),
      extensions: { prf: { evalByCredential: evalBy } } as AuthenticationExtensionsClientInputs,
    },
  }) as PublicKeyCredential | null
  if (!cred) throw new Error('Cancelled.')
  const out = (cred.getClientExtensionResults() as PrfResults).prf?.results?.first
  if (!out) throw new NoPrf()
  return { id: b64url(new Uint8Array(cred.rawId)), secret: new Uint8Array(out) }
}

// Makes a passkey for this person's chat keys and an entry that it alone can open.
export async function addPasskey(priv: Priv, user: { id: number; name: string }): Promise<Entry> {
  if (!passkeysPossible()) throw new NoPrf()
  const salt = random(32)
  const cred = await navigator.credentials.create({
    publicKey: {
      challenge: random(32), rp: { id: rpId(), name: 'ALPHA 12' },
      user: { id: random(16), name: `${user.name} · ALPHA 12`, displayName: `${user.name} (ALPHA 12)` },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' }, timeout: 120_000,
      extensions: { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs,
    },
  }) as PublicKeyCredential | null
  if (!cred) throw new Error('Cancelled.')
  const id = b64url(new Uint8Array(cred.rawId))
  const ext = (cred.getClientExtensionResults() as PrfResults).prf
  if (ext && ext.enabled === false) throw new NoPrf()
  // Some devices give the PRF output only when the passkey is used, so ask once more if it didn't come with create.
  const secret = ext?.results?.first ? new Uint8Array(ext.results.first) : (await prfFromGet([{ id, salt: toB64(salt) }])).secret
  const key = await hkdfKey(secret, salt, 'alpha12-passkey')
  return { kind: 'passkey', id, salt: toB64(salt), ...(await sealPriv(key, priv)) }
}

export async function openWithPasskey(entries: Entry[]): Promise<Priv> {
  const pk = entries.filter((e): e is Extract<Entry, { kind: 'passkey' }> => e.kind === 'passkey')
  if (!pk.length) throw new Error('No passkey is set up for your chats.')
  const { id, secret } = await prfFromGet(pk)
  const e = pk.find(x => x.id === id)
  if (!e) throw new Error('That passkey isn’t one of yours for ALPHA 12.')
  return openPriv(await hkdfKey(secret, fromB64(e.salt), 'alpha12-passkey'), e.iv, e.ct)
}

// ---------- recovery key ----------
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function newRecoveryKey() {
  const r = random(24)
  return Array.from(r, b => ALPHABET[b % 32]).join('').match(/.{4}/g)!.join('-')
}
const normRecovery = (k: string) => k.toUpperCase().replace(/[^A-Z0-9]/g, '')
async function recoveryKeyFor(code: string, salt: Uint8Array) {
  const base = await subtle().importKey('raw', enc.encode(normRecovery(code)), 'PBKDF2', false, ['deriveKey'])
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 200_000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
export async function addRecovery(priv: Priv, code: string): Promise<Entry> {
  const salt = random(16)
  return { kind: 'recovery', salt: toB64(salt), ...(await sealPriv(await recoveryKeyFor(code, salt), priv)) }
}
export async function openWithRecovery(entries: Entry[], code: string): Promise<Priv> {
  for (const e of entries) {
    if (e.kind !== 'recovery') continue
    try { return await openPriv(await recoveryKeyFor(code, fromB64(e.salt)), e.iv, e.ct) } catch { /* try the next */ }
  }
  throw new Error('That recovery key is not right.')
}

// ---------- 4-digit key ----------
// PBKDF2 of the 4 digits gives two halves: one proves the digits to the server, the other (with the server share)
// makes the key for the backup. The server never sees the digits or the second half.
async function pinHalves(pin: string, salt: Uint8Array) {
  const base = await subtle().importKey('raw', enc.encode(`alpha12:${pin}`), 'PBKDF2', false, ['deriveBits'])
  const bits = new Uint8Array(await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 300_000 }, base, 512))
  return { auth: toB64(bits.slice(0, 32)), half: bits.slice(32) }
}
const shareKey = async (half: Uint8Array, share: Uint8Array) => { const m = new Uint8Array(64); m.set(half); m.set(share, 32); return hkdfKey(m, new Uint8Array(32), 'alpha12-pin4') }
export const pin4Problem = (pin: string) => /^\d{4}$/.test(pin) ? null : 'Use exactly 4 digits.'

export async function makePin4(priv: Priv, pin: string) {
  const salt = random(16), share = random(32)
  const { auth, half } = await pinHalves(pin, salt)
  const blob = await sealPriv(await shareKey(half, share), priv)
  return { salt: toB64(salt), auth, share: toB64(share), blob }
}
export async function pin4Auth(pin: string, salt: string) { return pinHalves(pin, fromB64(salt)) }
export async function openPin4(half: Uint8Array, share: string, blob: { iv: string; ct: string }) {
  return openPriv(await shareKey(half, fromB64(share)), blob.iv, blob.ct)
}

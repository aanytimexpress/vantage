// End-to-end encryption for Messages. Runs in the browser only (the server never sees a private key, a conversation
// key, a Chat PIN or any message text). Built on the browser's own Web Crypto, no home-made crypto:
// - each person has two key pairs: ECDH P-256 (to receive conversation keys) and ECDSA P-256 (to sign what they send)
// - each conversation has a random AES-256-GCM key per "key version"; it is wrapped for every member with ECIES
//   (a fresh ECDH key pair, HKDF-SHA-256, AES-GCM) and signed by whoever wrapped it
// - messages and files are AES-256-GCM with the conversation key (files get their own random key inside the message)
// - the private keys are backed up encrypted with a key made from the Chat PIN (PBKDF2-SHA-256, 600,000 rounds)
// Node 20+ has the same Web Crypto, so tests/messages-crypto.test.ts runs this file as is.

const subtle = () => globalThis.crypto.subtle
const enc = new TextEncoder()
const dec = new TextDecoder()

export const PIN_ROUNDS = 600_000
export const MIN_PIN = 8

export const toB64 = (bytes: ArrayBuffer | Uint8Array) => {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let s = ''
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000))
  return btoa(s)
}
export const fromB64 = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0))
const random = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n))
export const randomId = () => globalThis.crypto.randomUUID()

const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' } as const
const SIGN = { name: 'ECDSA', hash: 'SHA-256' } as const

export type PublicKeys = { ecdh: JsonWebKey; ecdsa: JsonWebKey }
export type Identity = { ecdh: CryptoKey; ecdsa: CryptoKey } // private keys
export type Backup = { v: 1; salt: string; rounds: number; iv: string; ct: string }
export type Wrap = { by: number; byFp: string; epk: JsonWebKey; iv: string; ct: string; sig: string }
export type Sealed = { iv: string; ct: string }

// Only the public parts of a JWK, in a fixed order, so the same key always gives the same text.
const pubJwk = (k: JsonWebKey): JsonWebKey => ({ kty: k.kty, crv: k.crv, x: k.x, y: k.y })
const jwkText = (k: JsonWebKey) => `${k.crv}:${k.x}:${k.y}`

// A new identity. The private keys come back extractable once, only so the Chat PIN backup can be made.
export async function newIdentity() {
  const dh = await subtle().generateKey(ECDH, true, ['deriveBits']) as CryptoKeyPair
  const sg = await subtle().generateKey(ECDSA, true, ['sign', 'verify']) as CryptoKeyPair
  const pub: PublicKeys = { ecdh: pubJwk(await subtle().exportKey('jwk', dh.publicKey)), ecdsa: pubJwk(await subtle().exportKey('jwk', sg.publicKey)) }
  const priv = { ecdh: await subtle().exportKey('jwk', dh.privateKey), ecdsa: await subtle().exportKey('jwk', sg.privateKey) }
  return { pub, priv }
}

// Private keys as non-extractable CryptoKeys: they can be used and kept in IndexedDB, but never read out again.
export async function importIdentity(priv: { ecdh: JsonWebKey; ecdsa: JsonWebKey }): Promise<Identity> {
  return {
    ecdh: await subtle().importKey('jwk', priv.ecdh, ECDH, false, ['deriveBits']),
    ecdsa: await subtle().importKey('jwk', { ...priv.ecdsa, key_ops: ['sign'] }, ECDSA, false, ['sign']),
  }
}

async function pinKey(pin: string, salt: Uint8Array, rounds: number) {
  const base = await subtle().importKey('raw', enc.encode(pin.normalize('NFKC')), 'PBKDF2', false, ['deriveKey'])
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: rounds }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export function pinProblem(pin: string) {
  if (pin.length < MIN_PIN) return `Use at least ${MIN_PIN} characters.`
  if (!/[a-zA-Z]/.test(pin) || !/[0-9]/.test(pin)) return 'Use letters and numbers.'
  if (pin.length > 200) return 'That is too long.'
  return null
}

export async function makeBackup(priv: { ecdh: JsonWebKey; ecdsa: JsonWebKey }, pin: string, rounds = PIN_ROUNDS): Promise<Backup> {
  const salt = random(16), iv = random(12)
  const key = await pinKey(pin, salt, rounds)
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, enc.encode(JSON.stringify(priv)))
  return { v: 1, salt: toB64(salt), rounds, iv: toB64(iv), ct: toB64(ct) }
}

// Throws when the PIN is wrong (AES-GCM refuses to open).
export async function openBackup(backup: Backup, pin: string): Promise<Identity> {
  const key = await pinKey(pin, fromB64(backup.salt), backup.rounds)
  const plain = await subtle().decrypt({ name: 'AES-GCM', iv: fromB64(backup.iv) as BufferSource }, key, fromB64(backup.ct) as BufferSource)
  return importIdentity(JSON.parse(dec.decode(plain)))
}

// For changing the Chat PIN: opens the backup to the raw private keys so a new backup can be made at once.
export async function openBackupRaw(backup: Backup, pin: string): Promise<{ ecdh: JsonWebKey; ecdsa: JsonWebKey }> {
  const key = await pinKey(pin, fromB64(backup.salt), backup.rounds)
  const plain = await subtle().decrypt({ name: 'AES-GCM', iv: fromB64(backup.iv) as BufferSource }, key, fromB64(backup.ct) as BufferSource)
  return JSON.parse(dec.decode(plain))
}

// ---------- signatures ----------
const verifyKeys = new Map<string, Promise<CryptoKey>>()
const verifyKey = (jwk: JsonWebKey) => {
  const id = jwkText(jwk)
  let key = verifyKeys.get(id)
  if (!key) { key = subtle().importKey('jwk', { ...pubJwk(jwk), key_ops: ['verify'] }, ECDSA, false, ['verify']); verifyKeys.set(id, key) }
  return key
}
export async function sign(me: Identity, text: string) {
  return toB64(await subtle().sign(SIGN, me.ecdsa, enc.encode(text)))
}
export async function verify(jwk: JsonWebKey, text: string, sig: string) {
  try { return await subtle().verify(SIGN, await verifyKey(jwk), fromB64(sig) as BufferSource, enc.encode(text)) } catch { return false }
}

// ---------- conversation keys ----------
export const newConversationKey = () => random(32)
export const aesKey = (raw: Uint8Array) => subtle().importKey('raw', raw as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt'])

async function wrapSecret(shared: ArrayBuffer, info: string) {
  const base = await subtle().importKey('raw', shared, 'HKDF', false, ['deriveKey'])
  return subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
const wrapText = (convId: string, version: number, userId: number, w: Omit<Wrap, 'sig'>) => `wrap|${convId}|${version}|${userId}|${w.by}|${w.byFp}|${jwkText(w.epk)}|${w.iv}|${w.ct}`

// Wraps a conversation key for one member (their ECDH public key), signed by me so the server can't swap it.
export async function wrapFor(me: Identity, myId: number, myFp: string, convId: string, version: number, raw: Uint8Array, member: { id: number; ecdh: JsonWebKey }): Promise<Wrap> {
  const eph = await subtle().generateKey(ECDH, true, ['deriveBits']) as CryptoKeyPair
  const theirs = await subtle().importKey('jwk', pubJwk(member.ecdh), ECDH, false, [])
  const shared = await subtle().deriveBits({ name: 'ECDH', public: theirs }, eph.privateKey, 256)
  const info = `bappi-messages|${convId}|${version}|${member.id}`
  const key = await wrapSecret(shared, info)
  const iv = random(12)
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv: iv as BufferSource, additionalData: enc.encode(info) }, key, raw as BufferSource)
  const w = { by: myId, byFp: myFp, epk: pubJwk(await subtle().exportKey('jwk', eph.publicKey)), iv: toB64(iv), ct: toB64(ct) }
  return { ...w, sig: await sign(me, wrapText(convId, version, member.id, w)) }
}

// Opens a wrap meant for me. `signer` is the public signing key of whoever made it; a bad signature is refused.
export async function unwrap(me: Identity, myId: number, convId: string, version: number, w: Wrap, signer: JsonWebKey) {
  if (!await verify(signer, wrapText(convId, version, myId, w), w.sig)) throw new Error('The key for this chat has a bad signature.')
  const epk = await subtle().importKey('jwk', pubJwk(w.epk), ECDH, false, [])
  const shared = await subtle().deriveBits({ name: 'ECDH', public: epk }, me.ecdh, 256)
  const info = `bappi-messages|${convId}|${version}|${myId}`
  const key = await wrapSecret(shared, info)
  const raw = await subtle().decrypt({ name: 'AES-GCM', iv: fromB64(w.iv) as BufferSource, additionalData: enc.encode(info) }, key, fromB64(w.ct) as BufferSource)
  return new Uint8Array(raw)
}

// ---------- messages ----------
export const messageText = (convId: string, version: number, senderId: number, senderFp: string, kind: string, iv: string, ct: string) => `msg|${convId}|${version}|${senderId}|${senderFp}|${kind}|${iv}|${ct}`

export async function seal(key: CryptoKey, value: unknown, aad: string): Promise<Sealed> {
  const iv = random(12)
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv: iv as BufferSource, additionalData: enc.encode(aad) }, key, enc.encode(JSON.stringify(value)))
  return { iv: toB64(iv), ct: toB64(ct) }
}
export async function open<T = unknown>(key: CryptoKey, sealed: Sealed, aad: string): Promise<T> {
  const plain = await subtle().decrypt({ name: 'AES-GCM', iv: fromB64(sealed.iv) as BufferSource, additionalData: enc.encode(aad) }, key, fromB64(sealed.ct) as BufferSource)
  return JSON.parse(dec.decode(plain)) as T
}

// ---------- files ----------
// Each file gets its own random key; that key, the name and the type travel inside the (encrypted) message.
export async function encryptFile(data: ArrayBuffer) {
  const raw = random(32), iv = random(12)
  const key = await aesKey(raw)
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, data)
  return { blob: new Uint8Array(ct), key: toB64(raw), iv: toB64(iv) }
}
export async function decryptFile(data: ArrayBuffer, keyB64: string, ivB64: string) {
  const key = await aesKey(fromB64(keyB64))
  return subtle().decrypt({ name: 'AES-GCM', iv: fromB64(ivB64) as BufferSource }, key, data)
}

// Big files go in pieces: each piece is AES-GCM with the file's key, its own IV (base IV + piece number) and the
// piece number and "last piece" mark as extra data, so pieces can't be swapped, dropped or cut off unnoticed.
export const newFileKey = () => ({ key: toB64(random(32)), iv: toB64(random(12)) })
const pieceIv = (ivB64: string, i: number) => { const iv = fromB64(ivB64); const v = new DataView(iv.buffer); v.setUint32(8, v.getUint32(8) ^ i); return iv }
export async function encryptPiece(keyB64: string, ivB64: string, i: number, last: boolean, data: ArrayBuffer) {
  const key = await aesKey(fromB64(keyB64))
  return new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: pieceIv(ivB64, i) as BufferSource, additionalData: enc.encode(`piece|${i}|${last ? 1 : 0}`) }, key, data))
}
export async function decryptPiece(keyB64: string, ivB64: string, i: number, last: boolean, data: Uint8Array) {
  const key = await aesKey(fromB64(keyB64))
  return subtle().decrypt({ name: 'AES-GCM', iv: pieceIv(ivB64, i) as BufferSource, additionalData: enc.encode(`piece|${i}|${last ? 1 : 0}`) }, key, data as BufferSource)
}

// ---------- safety code ----------
// The same 60 digits on both phones means nobody swapped a key in between (like Signal's safety numbers).
export async function safetyCode(a: { id: number; pub: PublicKeys }, b: { id: number; pub: PublicKeys }) {
  const part = async (p: { id: number; pub: PublicKeys }) => new Uint8Array(await subtle().digest('SHA-256', enc.encode(`${p.id}|${jwkText(p.pub.ecdh)}|${jwkText(p.pub.ecdsa)}`)))
  const parts = [await part(a), await part(b)].sort((x, y) => toB64(x) < toB64(y) ? -1 : 1)
  const all = new Uint8Array(64); all.set(parts[0], 0); all.set(parts[1], 32)
  const digits: string[] = []
  for (let i = 0; i < 12; i++) {
    const n = ((all[i * 5] << 24) | (all[i * 5 + 1] << 16) | (all[i * 5 + 2] << 8) | all[i * 5 + 3]) >>> 0
    digits.push(String((n * 256 + all[i * 5 + 4]) % 100000).padStart(5, '0'))
  }
  return digits.join(' ')
}

// A short id for one version of someone's keys (they get a new one after a Chat PIN reset). Hex, 24 characters.
export const fingerprintOf = async (pub: PublicKeys) => Array.from(new Uint8Array(await subtle().digest('SHA-256', enc.encode(`${jwkText(pub.ecdh)}|${jwkText(pub.ecdsa)}`)))).slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('')

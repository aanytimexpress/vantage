'use client'
// The browser side of Messages: talks to /api/messages, keeps conversation keys in memory, encrypts before anything
// is sent and decrypts what comes back. Nothing readable is ever sent to the server.
import { upload } from '@vercel/blob/client'
import { ChatLog } from './log'
import {
  aesKey, decryptFile, decryptPiece, encryptFile, encryptPiece, newFileKey, fingerprintOf, messageText, newConversationKey, open, randomId, seal, sign, unwrap, verify, wrapFor,
  type Identity, type PublicKeys, type Sealed, type Wrap,
} from './crypto'

export type Member = { id: number; name: string; avatarUrl: string | null; role: string; active: boolean; lastReadId: number; typing: boolean; fp: string | null; pub: PublicKeys | null; status?: string; online?: boolean; lastSeen?: string | null }
export type RawMessage = { id: number; sender: number; senderFp: string | null; keyVersion: number | null; kind: string; iv: string | null; ct: string | null; sig: string | null; system: Record<string, unknown> | null; at: string }
export type Conv = {
  id: string; type: 'direct' | 'group'; keyVersion: number; membersVersion: number; rotateNeeded: boolean; encMeta: Sealed | null; metaVersion: number | null
  lastMessageAt: string; lastMessageId: number; myRole: string; left: boolean; lastReadId: number; unread: number; members: Member[]; last: RawMessage | null; wraps: Record<string, Wrap>
  missingWraps?: { userId: number; fp: string; versions: { version: number; wrap: Wrap }[] }[] | null
}
export type FileInfo = { id: string; name: string; type: string; size: number; key: string; iv: string; chunk?: number; voice?: { secs: number; wave: number[] } } // chunk: big file in encrypted pieces (on R2)
export type Payload =
  // m: people mentioned (@name), fwd: forwarded from another chat
  | { t: 'text'; body: string; reply?: number; n?: string; m?: number[]; fwd?: boolean }
  | { t: 'file'; file: FileInfo; body?: string; reply?: number; n?: string; fwd?: boolean }
  | { t: 'edit'; target: number; body: string; m?: number[] }
  | { t: 'react'; target: number; e: string; on: boolean }
export type GroupMeta = { name: string; photo?: string }
export type Shown = RawMessage & { payload?: Payload; verified?: boolean; error?: string }

export class ApiError extends Error { constructor(public status: number, message: string) { super(message) } }
export async function api<T = Record<string, unknown>>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(path, { ...init, cache: 'no-store', headers: init?.json !== undefined ? { 'Content-Type': 'application/json' } : undefined, body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body })
  const data = await res.json().catch(() => ({})) as Record<string, unknown>
  if (!res.ok) throw new ApiError(res.status, String(data.error ?? 'Something went wrong.'))
  return data as T
}

export class Engine {
  private logs = new Map<string, ChatLog>()
  log(convId: string) { let l = this.logs.get(convId); if (!l) { l = new ChatLog(this, convId); this.logs.set(convId, l) } return l }
  private keys = new Map<string, Promise<CryptoKey>>() // `${conv}:${version}`
  private pubs = new Map<string, PublicKeys>() // `${user}:${fp}`, checked against fp
  constructor(public me: { id: number; name: string }, public fp: string, public identity: Identity, public pub: PublicKeys) {
    this.pubs.set(`${me.id}:${fp}`, pub)
  }

  // Public keys: from member lists (checked against their fingerprint) or fetched by (user, fp).
  async learn(members: Member[]) {
    for (const m of members) {
      if (!m.pub || !m.fp || this.pubs.has(`${m.id}:${m.fp}`)) continue
      if (await fingerprintOf(m.pub) === m.fp) this.pubs.set(`${m.id}:${m.fp}`, m.pub)
    }
  }
  async pubFor(user: number, fp: string): Promise<PublicKeys | null> {
    const hit = this.pubs.get(`${user}:${fp}`)
    if (hit) return hit
    const { keys } = await api<{ keys: { user: number; fp: string; pub: PublicKeys }[] }>(`/api/messages/users?keys=${user}:${fp}`)
    for (const k of keys) if (await fingerprintOf(k.pub) === k.fp) this.pubs.set(`${k.user}:${k.fp}`, k.pub)
    return this.pubs.get(`${user}:${fp}`) ?? null
  }

  key(convId: string, version: number, wrap: Wrap | undefined): Promise<CryptoKey> | null {
    const id = `${convId}:${version}`
    const hit = this.keys.get(id)
    if (hit) return hit
    if (!wrap) return null
    const p = (async () => {
      const signer = await this.pubFor(wrap.by, wrap.byFp)
      if (!signer) throw new Error('Unknown key signer.')
      return aesKey(await unwrap(this.identity, this.me.id, convId, version, wrap, signer.ecdsa))
    })()
    p.catch(() => this.keys.delete(id))
    this.keys.set(id, p)
    return p
  }
  async learnWraps(convId: string, wraps: Record<string, Wrap>) {
    for (const [v, w] of Object.entries(wraps)) this.key(convId, Number(v), w)
  }

  async decrypt(convId: string, m: RawMessage): Promise<Shown> {
    if (m.kind === 'system' || !m.iv || !m.ct || m.keyVersion == null) return m
    try {
      const key = this.key(convId, m.keyVersion, undefined)
      if (!key) return { ...m, error: 'locked' }
      const payload = await open<Payload>(await key, { iv: m.iv, ct: m.ct }, `${convId}|${m.keyVersion}`)
      const signer = m.senderFp ? await this.pubFor(m.sender, m.senderFp) : null
      const verified = !!signer && !!m.sig && await verify(signer.ecdsa, messageText(convId, m.keyVersion, m.sender, m.senderFp ?? '', m.kind, m.iv, m.ct), m.sig)
      return { ...m, payload, verified }
    } catch { return { ...m, error: 'locked' } }
  }

  async meta(conv: Conv): Promise<GroupMeta | null> {
    if (!conv.encMeta || conv.metaVersion == null) return null
    const key = this.key(conv.id, conv.metaVersion, conv.wraps[String(conv.metaVersion)])
    if (!key) return null
    try { return await open<GroupMeta>(await key, conv.encMeta, `meta|${conv.id}|${conv.metaVersion}`) } catch { return null }
  }

  // skipNoKeys: a direct chat can start before the other person has keys; they get theirs later (fillWraps).
  private async wrapsFor(convId: string, version: number, raw: Uint8Array, members: Member[], skipNoKeys = false) {
    await this.learn(members)
    const out: { userId: number; wrap: Wrap }[] = []
    for (const m of members) {
      if (skipNoKeys && m.id !== this.me.id && !m.fp) continue
      const pub = m.id === this.me.id ? this.pub : m.fp ? this.pubs.get(`${m.id}:${m.fp}`) : null
      if (!pub) throw new Error(`${m.name} has not set up ALPHA 12.`)
      out.push({ userId: m.id, wrap: await wrapFor(this.identity, this.me.id, this.fp, convId, version, raw, { id: m.id, ecdh: pub.ecdh }) })
    }
    return out
  }

  async createDirect(other: Member) {
    const id = randomId(), raw = newConversationKey()
    const me: Member = { id: this.me.id, name: this.me.name, avatarUrl: null, role: 'member', active: true, lastReadId: 0, typing: false, fp: this.fp, pub: this.pub }
    const wraps = await this.wrapsFor(id, 1, raw, [me, other], true)
    return api<{ id: string; existing: boolean }>('/api/messages/conversations', { method: 'POST', json: { id, type: 'direct', memberIds: [other.id], wraps } })
  }
  async createGroup(meta: GroupMeta, others: Member[]) {
    const id = randomId(), raw = newConversationKey()
    const me: Member = { id: this.me.id, name: this.me.name, avatarUrl: null, role: 'admin', active: true, lastReadId: 0, typing: false, fp: this.fp, pub: this.pub }
    const wraps = await this.wrapsFor(id, 1, raw, [me, ...others], true)
    const encMeta = await seal(await aesKey(raw), meta, `meta|${id}|1`)
    return api<{ id: string; existing: boolean }>('/api/messages/conversations', { method: 'POST', json: { id, type: 'group', memberIds: others.map(o => o.id), wraps, encMeta } })
  }

  // A new key version for whoever is in the chat now (after someone joined, left or reset their Chat PIN).
  async rotate(convId: string, newMeta?: GroupMeta) {
    const c = await api<{ type: string; keyVersion: number; membersVersion: number; encMeta: Sealed | null; metaVersion: number | null; members: Member[]; left: boolean }>(`/api/messages/conversations/${convId}`)
    if (c.left) return
    let meta: GroupMeta | null = newMeta ?? null
    if (c.type === 'group' && !meta) {
      const st = await api<{ conversations: Conv[] }>('/api/messages/state')
      const conv = st.conversations.find(x => x.id === convId)
      meta = conv ? await this.meta(conv) : null
      if (!meta) throw new Error('This group’s name can’t be opened on this device yet.')
    }
    const version = c.keyVersion + 1, raw = newConversationKey()
    const wraps = await this.wrapsFor(convId, version, raw, c.members.filter(m => m.active), true)
    const encMeta = c.type === 'group' && meta ? await seal(await aesKey(raw), meta, `meta|${convId}|${version}`) : undefined
    await api(`/api/messages/conversations/${convId}/keys`, { method: 'POST', json: { fromVersion: c.keyVersion, membersVersion: c.membersVersion, wraps, encMeta } })
    this.keys.set(`${convId}:${version}`, aesKey(raw))
  }

  // The other person in a direct chat turned ALPHA 12 on after it started: wrap the key versions I hold for them,
  // so the messages that waited open on their side.
  async fillWraps(conv: Conv) {
    for (const miss of conv.missingWraps ?? []) await this.fillFor(conv, miss).catch(() => {})
  }
  private async fillFor(conv: Conv, miss: NonNullable<Conv['missingWraps']>[number]) {
    if (!miss.versions.length) return
    const other = conv.members.find(m => m.id === miss.userId)
    if (!other || other.fp !== miss.fp) return
    await this.learn([other])
    const pub = this.pubs.get(`${other.id}:${other.fp}`)
    if (!pub) return
    const wraps: { version: number; wrap: Wrap }[] = []
    for (const v of miss.versions) {
      const signer = await this.pubFor(v.wrap.by, v.wrap.byFp)
      if (!signer) continue
      const raw = await unwrap(this.identity, this.me.id, conv.id, v.version, v.wrap, signer.ecdsa).catch(() => null)
      if (!raw) continue
      wraps.push({ version: v.version, wrap: await wrapFor(this.identity, this.me.id, this.fp, conv.id, v.version, raw, { id: other.id, ecdh: pub.ecdh }) })
    }
    if (wraps.length) await api(`/api/messages/conversations/${conv.id}/keys`, { method: 'POST', json: { action: 'fill', userId: other.id, wraps } })
  }

  async setMeta(conv: Conv, meta: GroupMeta) {
    const key = this.key(conv.id, conv.keyVersion, conv.wraps[String(conv.keyVersion)])
    if (!key) throw new Error('This device doesn’t have the current key for this group yet.')
    const encMeta = await seal(await key, meta, `meta|${conv.id}|${conv.keyVersion}`)
    await api(`/api/messages/conversations/${conv.id}`, { method: 'PATCH', json: { encMeta, keyVersion: conv.keyVersion } })
  }

  async send(conv: Conv, payload: Payload, kind: 'msg' | 'meta' = 'msg') {
    const key = this.key(conv.id, conv.keyVersion, conv.wraps[String(conv.keyVersion)])
    if (!key) throw new ApiError(409, 'no-key')
    const sealed = await seal(await key, payload, `${conv.id}|${conv.keyVersion}`)
    const sig = await sign(this.identity, messageText(conv.id, conv.keyVersion, this.me.id, this.fp, kind, sealed.iv, sealed.ct))
    return api<{ id: number; at: string }>(`/api/messages/conversations/${conv.id}/messages`, { method: 'POST', json: { keyVersion: conv.keyVersion, kind, iv: sealed.iv, ct: sealed.ct, sig, senderFp: this.fp } })
  }

  // Call details, sealed with the chat's key and tied to this one call and direction (lib/messages/call.ts).
  async sealCall(conv: Conv, value: unknown, aad: string) {
    const key = this.key(conv.id, conv.keyVersion, conv.wraps[String(conv.keyVersion)])
    if (!key) throw new Error('This device doesn’t have the key for this chat yet. Send a message first.')
    return { v: conv.keyVersion, ...await seal(await key, value, aad) }
  }
  async openCall<T>(conv: Conv, sealed: { v: number; iv: string; ct: string }, aad: string): Promise<T> {
    const key = this.key(conv.id, sealed.v, conv.wraps[String(sealed.v)])
    if (!key) throw new Error('This device doesn’t have the key for this chat yet.')
    return open<T>(await key, sealed, aad)
  }

  private config: Promise<{ r2: boolean; maxFile: number }> | null = null
  limits() { this.config ??= api<{ r2: boolean; maxFile: number }>('/api/messages/config').catch(() => ({ r2: false, maxFile: 25 * 1024 * 1024 })); return this.config }

  // Encrypts the file here, uploads only the ciphertext, and returns what goes inside the (encrypted) message.
  async uploadFile(convId: string, file: File, onProgress?: (pct: number) => void): Promise<FileInfo> {
    const { r2, maxFile } = await this.limits()
    if (file.size > maxFile) throw new Error(`Files can be up to ${maxFile >= 1073741824 ? `${maxFile / 1073741824} GB` : `${Math.round(maxFile / 1048576)} MB`}.`)
    if (r2) return this.uploadBig(convId, file, onProgress)
    const data = await file.arrayBuffer()
    const enc = await encryptFile(data)
    const blob = await upload(`msg/${convId}/${randomId()}.bin`, new Blob([enc.blob as BlobPart], { type: 'application/octet-stream' }), {
      access: 'private', handleUploadUrl: '/api/messages/upload', clientPayload: convId, contentType: 'application/octet-stream',
      onUploadProgress: e => onProgress?.(e.percentage),
    })
    const { id } = await api<{ id: string }>('/api/messages/upload?register', { method: 'POST', json: { convId, pathname: blob.pathname, size: enc.blob.byteLength } })
    return { id, name: safeName(file.name), type: file.type || 'application/octet-stream', size: file.size, key: enc.key, iv: enc.iv }
  }
  // Big files: encrypted piece by piece and sent straight to R2 (never through the site), 4 pieces at a time.
  // A piece that fails is tried again, and if the connection drops the upload waits for it to come back.
  private async uploadBig(convId: string, file: File, onProgress?: (pct: number) => void): Promise<FileInfo> {
    const start = await api<{ uploadId: string; urls: string[]; chunk: number; parts: number }>('/api/messages/r2', { method: 'POST', json: { start: true, convId, size: file.size } })
    const fk = newFileKey()
    const done = new Array<number>(start.parts).fill(0)
    const etags: string[] = []
    const report = () => onProgress?.(done.reduce((a, b) => a + b, 0) / file.size * 100)
    const putPiece = async (i: number) => {
      const last = i === start.parts - 1
      const plain = await file.slice(i * start.chunk, Math.min(file.size, (i + 1) * start.chunk)).arrayBuffer()
      const body = await encryptPiece(fk.key, fk.iv, i, last, plain)
      for (let attempt = 0; ; attempt++) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) await new Promise(r => window.addEventListener('online', r, { once: true }))
        try {
          etags[i] = await putWithProgress(start.urls[i], body, loaded => { done[i] = Math.min(plain.byteLength, loaded); report() })
          done[i] = plain.byteLength; report(); return
        } catch (e) {
          if (attempt >= 6) throw e
          await new Promise(r => setTimeout(r, Math.min(30_000, 1000 * 2 ** attempt)))
        }
      }
    }
    try {
      let next = 0
      await Promise.all(Array.from({ length: Math.min(4, start.parts) }, async () => { while (next < start.parts) await putPiece(next++) }))
      const { id } = await api<{ id: string }>('/api/messages/r2', { method: 'POST', json: { uploadId: start.uploadId, parts: etags.map((etag, i) => ({ n: i + 1, etag })) } })
      return { id, name: safeName(file.name), type: file.type || 'application/octet-stream', size: file.size, key: fk.key, iv: fk.iv, chunk: start.chunk }
    } catch (e) {
      void api('/api/messages/r2', { method: 'POST', json: { uploadId: start.uploadId, abort: true } }).catch(() => {})
      throw e instanceof Error ? e : new Error('The file was not sent.')
    }
  }

  async downloadFile(info: FileInfo, onProgress?: (pct: number) => void): Promise<Blob> {
    if (info.chunk) return this.downloadBig(info, onProgress)
    const res = await fetch(`/api/messages/files/${info.id}`, { cache: 'no-store' })
    if (!res.ok) throw new Error('The file could not be downloaded.')
    const plain = await decryptFile(await res.arrayBuffer(), info.key, info.iv)
    return new Blob([plain], { type: safeType(info.type) })
  }
  private downloadBig(info: FileInfo, onProgress?: (pct: number) => void) { return downloadBigImpl(info, onProgress) }
}

// Big files come back 4 pieces at a time straight from R2 (ranged downloads), each piece decrypted as it lands.
async function downloadBigImpl(info: FileInfo, onProgress?: (pct: number) => void): Promise<Blob> {
  const { url } = await api<{ url: string }>(`/api/messages/files/${info.id}`)
  const chunk = info.chunk!, piece = chunk + 16
  const total = Math.max(1, Math.ceil(info.size / chunk))
  const out: Blob[] = new Array(total)
  let next = 0, done = 0
  const getPiece = async (i: number) => {
    const from = i * piece, to = i === total - 1 ? info.size + 16 * total - 1 : from + piece - 1
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(url, { headers: { Range: `bytes=${from}-${to}` }, cache: 'no-store' })
        if (res.status !== 206 && !(res.status === 200 && total === 1)) throw new Error(`Download failed (${res.status}).`)
        const plain = await decryptPiece(info.key, info.iv, i, i === total - 1, new Uint8Array(await res.arrayBuffer()))
        out[i] = new Blob([plain]); done++; onProgress?.(done / total * 100); return
      } catch (e) {
        if (e instanceof DOMException && e.name === 'OperationError') throw new Error('The file could not be decrypted.')
        if (attempt >= 5) throw e
        if (typeof navigator !== 'undefined' && !navigator.onLine) await new Promise(r => window.addEventListener('online', r, { once: true }))
        await new Promise(r => setTimeout(r, Math.min(20_000, 800 * 2 ** attempt)))
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, total) }, async () => { while (next < total) await getPiece(next++) }))
  return new Blob(out, { type: safeType(info.type) })
}

function putWithProgress(url: string, body: Uint8Array, onLoaded: (n: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest()
    x.open('PUT', url)
    x.upload.onprogress = e => onLoaded(e.loaded)
    x.onload = () => { const etag = x.getResponseHeader('ETag'); if (x.status >= 200 && x.status < 300 && etag) resolve(etag); else reject(new Error(x.status ? `Upload failed (${x.status}).` : 'Upload failed.')) }
    x.onerror = () => reject(new Error('Upload failed.'))
    x.send(new Blob([body as BlobPart]))
  })
}

// File names and types come from other people: keep them plain.
export const safeName = (name: string) => (name.replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, '_').replace(/^\.+/, '').trim() || 'file').slice(0, 120)
const SAFE_TYPES = /^(image\/(jpeg|png|gif|webp|avif)|application\/(pdf|zip|x-zip-compressed|octet-stream)|text\/plain|video\/(mp4|webm)|audio\/(mpeg|mp4|ogg|wav|webm))$/
export const safeType = (type: string) => SAFE_TYPES.test(type) ? type : 'application/octet-stream'
export const isPreviewImage = (type: string) => /^image\/(jpeg|png|gif|webp|avif)$/.test(type)

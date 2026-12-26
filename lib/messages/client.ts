'use client'
// The browser side of Messages: talks to /api/messages, keeps conversation keys in memory, encrypts before anything
// is sent and decrypts what comes back. Nothing readable is ever sent to the server.
import { upload } from '@vercel/blob/client'
import {
  aesKey, decryptFile, encryptFile, fingerprintOf, messageText, newConversationKey, open, randomId, seal, sign, unwrap, verify, wrapFor,
  type Identity, type PublicKeys, type Sealed, type Wrap,
} from './crypto'

export type Member = { id: number; name: string; avatarUrl: string | null; role: string; active: boolean; lastReadId: number; typing: boolean; fp: string | null; pub: PublicKeys | null }
export type RawMessage = { id: number; sender: number; senderFp: string | null; keyVersion: number | null; kind: string; iv: string | null; ct: string | null; sig: string | null; system: Record<string, unknown> | null; at: string }
export type Conv = {
  id: string; type: 'direct' | 'group'; keyVersion: number; membersVersion: number; rotateNeeded: boolean; encMeta: Sealed | null; metaVersion: number | null
  lastMessageAt: string; lastMessageId: number; myRole: string; left: boolean; lastReadId: number; unread: number; members: Member[]; last: RawMessage | null; wraps: Record<string, Wrap>
}
export type FileInfo = { id: string; name: string; type: string; size: number; key: string; iv: string }
export type Payload =
  | { t: 'text'; body: string; reply?: number; n?: string }
  | { t: 'file'; file: FileInfo; body?: string; reply?: number; n?: string }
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

  private async wrapsFor(convId: string, version: number, raw: Uint8Array, members: Member[]) {
    await this.learn(members)
    const out: { userId: number; wrap: Wrap }[] = []
    for (const m of members) {
      const pub = m.id === this.me.id ? this.pub : m.fp ? this.pubs.get(`${m.id}:${m.fp}`) : null
      if (!pub) throw new Error(`${m.name} has not set up Messages.`)
      out.push({ userId: m.id, wrap: await wrapFor(this.identity, this.me.id, this.fp, convId, version, raw, { id: m.id, ecdh: pub.ecdh }) })
    }
    return out
  }

  async createDirect(other: Member) {
    const id = randomId(), raw = newConversationKey()
    const me: Member = { id: this.me.id, name: this.me.name, avatarUrl: null, role: 'member', active: true, lastReadId: 0, typing: false, fp: this.fp, pub: this.pub }
    const wraps = await this.wrapsFor(id, 1, raw, [me, other])
    return api<{ id: string; existing: boolean }>('/api/messages/conversations', { method: 'POST', json: { id, type: 'direct', memberIds: [other.id], wraps } })
  }
  async createGroup(meta: GroupMeta, others: Member[]) {
    const id = randomId(), raw = newConversationKey()
    const me: Member = { id: this.me.id, name: this.me.name, avatarUrl: null, role: 'admin', active: true, lastReadId: 0, typing: false, fp: this.fp, pub: this.pub }
    const wraps = await this.wrapsFor(id, 1, raw, [me, ...others])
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
    const wraps = await this.wrapsFor(convId, version, raw, c.members.filter(m => m.active))
    const encMeta = c.type === 'group' && meta ? await seal(await aesKey(raw), meta, `meta|${convId}|${version}`) : undefined
    await api(`/api/messages/conversations/${convId}/keys`, { method: 'POST', json: { fromVersion: c.keyVersion, membersVersion: c.membersVersion, wraps, encMeta } })
    this.keys.set(`${convId}:${version}`, aesKey(raw))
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

  // Encrypts the file here, uploads only the ciphertext, and returns what goes inside the (encrypted) message.
  async uploadFile(convId: string, file: File, onProgress?: (pct: number) => void): Promise<FileInfo> {
    const data = await file.arrayBuffer()
    const enc = await encryptFile(data)
    const blob = await upload(`msg/${convId}/${randomId()}.bin`, new Blob([enc.blob as BlobPart], { type: 'application/octet-stream' }), {
      access: 'private', handleUploadUrl: '/api/messages/upload', clientPayload: convId, contentType: 'application/octet-stream',
      onUploadProgress: e => onProgress?.(e.percentage),
    })
    const { id } = await api<{ id: string }>('/api/messages/upload?register', { method: 'POST', json: { convId, pathname: blob.pathname, size: enc.blob.byteLength } })
    return { id, name: safeName(file.name), type: file.type || 'application/octet-stream', size: file.size, key: enc.key, iv: enc.iv }
  }
  async downloadFile(info: FileInfo): Promise<Blob> {
    const res = await fetch(`/api/messages/files/${info.id}`, { cache: 'no-store' })
    if (!res.ok) throw new Error('The file could not be downloaded.')
    const plain = await decryptFile(await res.arrayBuffer(), info.key, info.iv)
    return new Blob([plain], { type: safeType(info.type) })
  }
}

// File names and types come from other people: keep them plain.
export const safeName = (name: string) => (name.replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, '_').replace(/^\.+/, '').trim() || 'file').slice(0, 120)
const SAFE_TYPES = /^(image\/(jpeg|png|gif|webp|avif)|application\/(pdf|zip|x-zip-compressed|octet-stream)|text\/plain|video\/(mp4|webm)|audio\/(mpeg|mp4|ogg|wav|webm))$/
export const safeType = (type: string) => SAFE_TYPES.test(type) ? type : 'application/octet-stream'
export const isPreviewImage = (type: string) => /^image\/(jpeg|png|gif|webp|avif)$/.test(type)

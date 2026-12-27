'use client'
// One chat's messages in this browser. It is filled from what the device remembers first, then brought up to date,
// and stays in memory, so going back to a chat costs nothing. The remembered part never has a gap in it: it always
// runs from some message up to the newest one this device has seen.
import { api, type Engine, type FileInfo, type RawMessage, type Shown } from './client'
import type { Wrap } from './crypto'
import { dropMessages, lastMessages, recall, remember, saveMessages } from './store'

type Page = { messages: RawMessage[]; wraps: Record<string, Wrap>; more: boolean; pins?: RawMessage[] }
type Head = { wraps: Record<string, Wrap>; complete: boolean; pins: RawMessage[] }
export type MediaItem = { id: number; at: string; sender: number; file?: FileInfo; link?: string }
const PAGE = 60

export class ChatLog {
  msgs: Shown[] = []
  pins: Shown[] = []
  more = false
  ready = false
  error = ''
  private head: Head = { wraps: {}, complete: false, pins: [] }
  private listeners = new Set<() => void>()
  private opening: Promise<void> | null = null
  private running: Promise<void> | null = null
  private again = false
  private media: { items: Map<number, MediaItem[]>; gone: Set<number>; upTo: number } | null = null
  constructor(private engine: Engine, readonly id: string) {}
  private get me() { return this.engine.me.id }
  private get headKey() { return `${this.me}:chat:${this.id}` }

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  version = 0
  private changed() { this.version++; this.listeners.forEach(f => f()) }
  get lastId() { return this.msgs.at(-1)?.id ?? 0 }

  private async learn(p: { wraps?: Record<string, Wrap>; pins?: RawMessage[] }) {
    if (p.wraps) { await this.engine.learnWraps(this.id, p.wraps); Object.assign(this.head.wraps, p.wraps) }
    if (p.pins) { this.head.pins = p.pins; this.pins = await this.decrypt(p.pins) }
  }
  private decrypt(list: RawMessage[]) { return Promise.all(list.map(m => this.engine.decrypt(this.id, m))) }
  private saveHead() { return remember(this.headKey, this.head) }

  open() { this.opening ??= this.load(); return this.opening }
  private async load() {
    const head = await recall<Head>(this.headKey)
    if (head) {
      this.head = head
      await this.engine.learnWraps(this.id, head.wraps)
      const shown = await this.decrypt(await lastMessages(this.me, this.id, PAGE))
      // a key that arrived later: ask again instead of showing locked messages
      if (shown.length && !shown.some(m => m.error)) {
        this.msgs = shown; this.pins = await this.decrypt(head.pins); this.more = !head.complete || shown.length === PAGE
        this.ready = true; this.changed()
      }
    }
    await this.sync()
  }

  // Bring the chat up to date. Calls while it runs are folded into one more round.
  sync(): Promise<void> {
    if (this.running) { this.again = true; return this.running }
    this.running = (async () => {
      do { this.again = false; await this.round() } while (this.again)
    })().finally(() => { this.running = null })
    return this.running
  }
  private async round() {
    try {
      if (!this.msgs.length) {
        const p = await api<Page>(`/api/messages/conversations/${this.id}/messages`)
        await this.learn(p)
        await dropMessages(this.me, this.id)
        this.msgs = await this.decrypt(p.messages); this.more = p.more; this.head.complete = !p.more
        void saveMessages(this.me, this.id, p.messages); void this.saveHead()
      } else {
        for (let more = true; more;) {
          const p = await api<Page>(`/api/messages/conversations/${this.id}/messages?after=${this.lastId}`)
          more = p.more
          if (!p.messages.length) break
          await this.learn(p)
          const fresh = (await this.decrypt(p.messages)).filter(m => m.id > this.lastId)
          this.msgs = [...this.msgs, ...fresh]
          await saveMessages(this.me, this.id, p.messages); void this.saveHead()
          await this.deletions(fresh)
          if (fresh.some(m => m.system?.e === 'pin')) await this.loadPins()
        }
      }
      this.error = ''
    } catch (e) { this.error = e instanceof Error ? e.message : 'Could not load messages.'; if (!this.msgs.length) { this.ready = true; this.changed(); return } }
    this.ready = true; this.changed()
  }
  private async loadPins() { await this.learn(await api<{ pins: RawMessage[] }>(`/api/messages/conversations/${this.id}/messages?pins=1`)); void this.saveHead() }
  // Someone deleted a message for everyone: this device forgets it too.
  private async deletions(list: Shown[]) {
    const gone = new Set(list.filter(m => m.system?.e === 'del').map(m => Number(m.system!.target)))
    if (!gone.size) return
    const blank = (m: Shown): Shown => gone.has(m.id) ? { id: m.id, sender: m.sender, senderFp: null, keyVersion: null, kind: m.kind, iv: null, ct: null, sig: null, system: { e: 'deleted' }, at: m.at } : m
    this.msgs = this.msgs.map(blank).filter(m => !(m.payload?.t === 'edit' && gone.has(m.payload.target)))
    this.pins = this.pins.filter(m => !gone.has(m.id)); this.head.pins = this.head.pins.filter(m => !gone.has(m.id))
    if (this.media) gone.forEach(id => { this.media!.items.delete(id); this.media!.gone.add(id) })
    // also a copy further back that is not on screen
    for (const id of gone) { const [m] = await lastMessages(this.me, this.id, 1, id + 1); if (m?.id === id) await saveMessages(this.me, this.id, [{ ...blank(m), }]) }
    void this.saveHead()
  }

  private async page(before: number, n: number): Promise<{ list: RawMessage[]; more: boolean }> {
    const kept = await lastMessages(this.me, this.id, n, before)
    if (kept.length === n || (kept.length && this.head.complete) || this.head.complete) return { list: kept, more: kept.length === n }
    const from = kept[0]?.id ?? before
    const p = await api<Page>(`/api/messages/conversations/${this.id}/messages?before=${from}&n=${Math.max(PAGE, n)}`)
    await this.learn({ wraps: p.wraps })
    await saveMessages(this.me, this.id, p.messages)
    if (!p.more) this.head.complete = true
    void this.saveHead()
    return { list: [...p.messages, ...kept], more: p.more }
  }
  async older() {
    const first = this.msgs[0]
    if (!first) return
    const { list, more } = await this.page(first.id, PAGE)
    const shown = await this.decrypt(list)
    this.msgs = [...shown.filter(m => m.id < this.msgs[0].id), ...this.msgs]; this.more = more
    this.changed()
  }
  // Load back until a message is there (a pinned one, or one opened from the media center).
  async reach(id: number) { while (this.more && this.msgs.length && this.msgs[0].id > id) await this.older(); return this.msgs.some(m => m.id === id) }

  // Every photo, file, voice message and link of this chat, newest first. Reads the whole chat once, then only what is new.
  async allMedia(onProgress?: (items: MediaItem[]) => void): Promise<MediaItem[]> {
    await this.open()
    const md = this.media ??= { items: new Map(), gone: new Set(), upTo: 0 }
    const take = (list: Shown[]) => {
      for (const m of list) {
        if (m.system?.e === 'deleted') { md.items.delete(m.id); continue }
        if (m.kind !== 'msg' || !m.payload || md.gone.has(m.id)) continue
        const p = m.payload, base = { id: m.id, at: m.at, sender: m.sender }
        if (p.t === 'file') md.items.set(m.id, [{ ...base, file: p.file }])
        else if (p.t === 'text') { const l = linksIn(p.body); if (l.length) md.items.set(m.id, l.map(link => ({ ...base, link }))) }
      }
    }
    const all = () => [...md.items.values()].flat().sort((a, b) => b.id - a.id)
    const top = this.lastId, stop = md.upTo
    take(this.msgs); onProgress?.(all())
    let before = this.msgs[0]?.id ?? 0, more = this.more
    while (more && before > stop + 1) {
      const p = await this.page(before, 200)
      if (!p.list.length) break
      take(await this.decrypt(p.list)); onProgress?.(all())
      before = p.list[0].id; more = p.more
    }
    md.upTo = top
    return all()
  }
}

export const LINK = /\bhttps?:\/\/[^\s<>"'`]+[^\s<>"'`.,;:!?)\]}]/gi
export const linksIn = (text: string) => Array.from(new Set(text.match(LINK) ?? []))

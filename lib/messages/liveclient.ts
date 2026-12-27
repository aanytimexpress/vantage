'use client'
// Listens on this person's private channel (lib/messages/live.ts) for "something is new" notes.
import type { Note } from './live'

export class Live {
  up = false
  private ws: WebSocket | null = null
  private beat: ReturnType<typeof setInterval> | null = null
  private retry: ReturnType<typeof setTimeout> | null = null
  private tries = 0
  private stopped = false
  private missed = false
  constructor(private cfg: { url: string; topic: string }, private onNote: (n: Note) => void, private onUp: (up: boolean) => void) { this.connect(); window.addEventListener('online', this.now) }
  private now = () => { if (!this.up && !this.stopped) { this.tries = 0; this.connect() } }
  private connect() {
    if (this.retry) clearTimeout(this.retry)
    this.drop()
    let ref = 1
    let ws: WebSocket
    try { ws = new WebSocket(this.cfg.url) } catch { return this.later() }
    this.ws = ws
    const say = (topic: string, event: string, payload: unknown, join?: string) => { if (ws.readyState === 1) ws.send(JSON.stringify({ topic, event, payload, ref: String(ref++), ...(join ? { join_ref: join } : {}) })) }
    const topic = `realtime:${this.cfg.topic}`
    ws.onopen = () => {
      say(topic, 'phx_join', { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false } }, '1')
      this.missed = false
      this.beat = setInterval(() => { if (this.missed) { ws.close(); return } this.missed = true; say('phoenix', 'heartbeat', {}) }, 25_000)
    }
    ws.onmessage = e => {
      const m = JSON.parse(e.data as string) as { topic: string; event: string; payload?: { status?: string; event?: string; payload?: Note } }
      if (m.topic === 'phoenix') { this.missed = false; return }
      if (m.topic !== topic) return
      if (m.event === 'phx_reply') { if (m.payload?.status === 'ok') { if (!this.up) { this.up = true; this.tries = 0; this.onUp(true) } } else ws.close() }
      else if (m.event === 'broadcast' && m.payload?.event === 'note' && m.payload.payload) this.onNote(m.payload.payload)
      else if (m.event === 'phx_error' || m.event === 'phx_close') ws.close()
    }
    ws.onclose = () => { if (this.ws === ws) { this.drop(); this.later() } }
  }
  private drop() { if (this.beat) clearInterval(this.beat); this.beat = null; const w = this.ws; this.ws = null; if (w) { w.onclose = null; w.onmessage = null; try { w.close() } catch { /* already closed */ } } if (this.up) { this.up = false; this.onUp(false) } }
  private later() { if (!this.stopped) this.retry = setTimeout(() => this.connect(), Math.min(60_000, 1500 * 2 ** this.tries++) + Math.random() * 1000) }
  stop() { this.stopped = true; window.removeEventListener('online', this.now); if (this.retry) clearTimeout(this.retry); this.up = false; this.drop() }
}

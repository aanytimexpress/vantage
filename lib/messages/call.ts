'use client'
// One audio call in this browser: the microphone, the WebRTC connection and the check-ins with the server.
// Connection details are sealed with the chat's key before they leave (see lib/messages/calls.ts), and WebRTC
// encrypts the sound itself between the two browsers.
import { ApiError, api, type Conv, type Engine } from './client'
import { Peer, askMic, askScreen, canShareScreen } from './peer'

export type Incoming = { id: string; convId: string; from: number; name: string; avatarUrl: string | null; offer: { v: number; iv: string; ct: string } }
export type Phase = 'calling' | 'connecting' | 'active' | 'weak' | 'over'
export type Person = { id: number; on: boolean; muted: boolean; talking: boolean }
export type CallView = {
  id: string; convId: string; out: boolean; phase: Phase; muted: boolean; since: number | null; note: string
  group: boolean; people: Person[]; canShare: boolean; sharing: boolean; screen: { by: number; stream: MediaStream } | null; warn: string
}
export type GroupInfo = { id: string; convId: string; from: number; name: string; people: number[]; startedAt: string; ring: boolean }
export interface AnyCall { view: CallView; mute(): void; share(): Promise<void>; close(note?: string): Promise<void>; leave(): void }
const screenProblem = (e: unknown) => e instanceof DOMException && e.name === 'NotAllowedError' ? '' : 'The screen could not be shared. Try again.'

const RING_MS = 45_000, CONNECT_MS = 25_000
const url = '/api/messages/calls'
const post = <T = Record<string, unknown>>(json: Record<string, unknown>) => api<T>(url, { method: 'POST', json })

export const micProblem = (e: unknown) => {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'The microphone is blocked. Click the icon next to the site address, allow the microphone, then call again.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No microphone was found on this device.'
  if (name === 'NotReadableError') return 'Another program is using the microphone. Close it and try again.'
  return e instanceof Error && e.message ? e.message : 'The call did not start. Try again.'
}

export class AudioCall implements AnyCall {
  view: CallView
  private peer: Peer | null = null
  private screen: MediaStream | null = null
  private mic: MediaStream | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  private limit: ReturnType<typeof setTimeout> | null = null
  private sent = false // the server knows this call
  private answered = false
  private over = false

  constructor(private engine: Engine, private conv: Conv, id: string, out: boolean, private onChange: (v: CallView) => void, private onSound: (s: MediaStream) => void) {
    this.view = { id, convId: conv.id, out, phase: out ? 'calling' : 'connecting', muted: false, since: null, note: '', group: false, people: [], canShare: false, sharing: false, screen: null, warn: '' }
    onChange(this.view)
    window.addEventListener('alpha12:callnote', this.hurry)
  }
  private set(change: Partial<CallView>) { this.view = { ...this.view, ...change }; this.onChange(this.view) }
  private aad(side: 'offer' | 'answer') { return `call|${this.conv.id}|${this.view.id}|${side}` }

  private async prepare() {
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') throw new Error('This browser can’t make calls.')
    const mic = await askMic()
    if (this.over) { mic.getTracks().forEach(t => t.stop()); return null }
    this.mic = mic
    const { iceServers } = await api<{ iceServers: RTCIceServer[] }>(url)
    if (this.over) return null
    const other = this.conv.members.find(m => m.id !== this.engine.me.id)?.id ?? 0
    this.peer = new Peer(iceServers, mic, {
      sound: this.onSound,
      screen: s => { if (!this.over) this.set({ screen: s ? { by: other, stream: s } : null }) },
      state: st => {
        if (this.over) return
        if (st === 'connected') { if (this.limit) clearTimeout(this.limit); this.set({ phase: 'active', since: this.view.since ?? Date.now(), canShare: canShareScreen() }) }
        else if (st === 'disconnected') this.set({ phase: 'weak' })
        else if (st === 'failed') void this.fail()
      },
    })
    return this.peer
  }

  async start() {
    try {
      const peer = await this.prepare()
      if (!peer) return
      const offer = await this.engine.sealCall(this.conv, await peer.offer(), this.aad('offer'))
      if (this.over) return
      this.sent = true
      await post({ do: 'start', id: this.view.id, convId: this.conv.id, offer })
      if (this.over) { void this.tell(); return } // cancelled while it was being placed
      this.limit = setTimeout(() => { if (!this.answered) void this.close('No answer') }, RING_MS)
      this.poll()
    } catch (e) { if (e instanceof ApiError) this.sent = false; void this.close(micProblem(e)) }
  }
  async accept(offer: Incoming['offer']) {
    this.sent = true; this.answered = true
    try {
      const peer = await this.prepare()
      if (!peer) return
      const answer = await this.engine.sealCall(this.conv, await peer.answer(await this.engine.openCall<RTCSessionDescriptionInit>(this.conv, offer, this.aad('offer'))), this.aad('answer'))
      if (this.over) return
      await post({ do: 'answer', id: this.view.id, answer })
      this.connecting(); this.poll()
    } catch (e) { if (e instanceof ApiError && e.status === 410) this.sent = false; void this.close(micProblem(e)) }
  }
  private connecting() { if (this.limit) clearTimeout(this.limit); this.limit = setTimeout(() => { if (!this.view.since) void this.fail() }, CONNECT_MS) }
  private fail() { return this.close(this.view.since ? 'The connection was lost' : 'Could not connect. One of the two networks blocks calls. Try another network, for example a phone hotspot.', !this.view.since) }

  // An instant note about a call (answered, hung up): look now instead of at the next check.
  private hurry = () => { if (!this.over && this.timer) { clearTimeout(this.timer); this.poll(0) } }
  private poll(wait = this.view.since ? 4000 : 1500) {
    this.timer = setTimeout(async () => {
      this.timer = null
      if (this.over) return
      try {
        const s = await post<{ status: string; result: string | null; answer: Incoming['offer'] | null }>({ do: 'poll', id: this.view.id })
        if (this.over) return
        if (s.status === 'ended') { this.sent = false; return void this.close(s.result === 'declined' ? 'Declined' : s.result === 'missed' ? 'No answer' : s.result === 'failed' ? 'Could not connect' : 'Call ended') }
        if (s.answer && !this.answered && this.peer) {
          this.answered = true
          this.set({ phase: 'connecting' }); this.connecting()
          await this.peer.accept(await this.engine.openCall<RTCSessionDescriptionInit>(this.conv, s.answer, this.aad('answer')))
        }
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) { this.sent = false; return void this.close('Call ended') }
        if (!(e instanceof ApiError) && !(e instanceof TypeError)) return void this.close('The call could not be opened safely.')
      }
      if (!this.over) this.poll()
    }, wait)
  }

  mute() { const muted = !this.view.muted; this.mic?.getAudioTracks().forEach(t => { t.enabled = !muted }); this.set({ muted }) }
  async share() {
    if (this.screen) return this.unshare()
    try {
      const s = await askScreen(), track = s.getVideoTracks()[0]
      if (this.over || !this.peer) { s.getTracks().forEach(t => t.stop()); return }
      track.contentHint = 'detail'; track.onended = () => void this.unshare()
      this.screen = s; await this.peer.setScreen(track); this.set({ sharing: true, warn: '' })
    } catch (e) { this.set({ warn: screenProblem(e) }) }
  }
  private async unshare() { this.screen?.getTracks().forEach(t => { t.onended = null; t.stop() }); this.screen = null; await this.peer?.setScreen(null).catch(() => {}); if (!this.over) this.set({ sharing: false }) }
  private tell(failed = false) { return post({ do: 'end', id: this.view.id, failed }).catch(() => {}) }
  async close(note = 'Call ended', failed = false) {
    if (this.over) return
    this.over = true
    window.removeEventListener('alpha12:callnote', this.hurry)
    if (this.timer) clearTimeout(this.timer)
    if (this.limit) clearTimeout(this.limit)
    this.mic?.getTracks().forEach(t => t.stop())
    this.screen?.getTracks().forEach(t => t.stop())
    this.peer?.close()
    this.set({ phase: 'over', note, screen: null, sharing: false })
    if (this.sent) await this.tell(failed)
  }
  // The page is going away: tell the other side without waiting.
  leave() {
    if (this.over || !this.sent) return
    navigator.sendBeacon(url, new Blob([JSON.stringify({ do: 'end', id: this.view.id })], { type: 'application/json' }))
  }
}
export const decline = (id: string) => post({ do: 'end', id }).catch(() => {})

// A group call: a direct connection to each person in it. The one who came later calls the ones who were there.
type Link = { seq: number; n: number; peer: Peer; mine: boolean; person: Person; audio: HTMLAudioElement; at: number; up: boolean }
type Signal = { id: number; from: number; kind: 'offer' | 'answer'; seq: number; toSeq: number; n: number; sealed: Incoming['offer'] }
export class GroupCall implements AnyCall {
  view: CallView
  private links = new Map<number, Link>()
  private mic: MediaStream | null = null
  private screen: MediaStream | null = null
  private ice: RTCIceServer[] = []
  private seq = 0
  private after = 0
  private joined = false
  private over = false
  private timer: ReturnType<typeof setTimeout> | null = null
  private meter: ReturnType<typeof setInterval> | null = null
  private polling = false
  private pollAgain = false
  constructor(private engine: Engine, private conv: () => Conv, id: string, out: boolean, private onChange: (v: CallView) => void) {
    this.view = { id, convId: conv().id, out, phase: 'connecting', muted: false, since: null, note: '', group: true, people: [], canShare: canShareScreen(), sharing: false, screen: null, warn: '' }
    onChange(this.view)
    window.addEventListener('alpha12:callnote', this.hurry)
  }
  private set(change: Partial<CallView>) { this.view = { ...this.view, ...change }; this.onChange(this.view) }
  private people() { return [...this.links.values()].map(l => l.person) }
  private aad(from: number, to: number, kind: string, a: number, b: number, n: number) { return `gcall|${this.view.convId}|${this.view.id}|${from}>${to}|${kind}|${a}|${b}|${n}` }

  async join() {
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') throw new Error('This browser can’t make calls.')
      const mic = await askMic()
      if (this.over) { mic.getTracks().forEach(t => t.stop()); return }
      this.mic = mic
      this.ice = (await api<{ iceServers: RTCIceServer[] }>(url)).iceServers
      if (this.over) return
      const j = await post<{ id: string; seq: number }>({ do: 'gjoin', id: this.view.id, convId: this.view.convId })
      this.seq = j.seq; this.joined = true
      if (this.over) { void this.tell(j.id); return }
      this.set({ id: j.id, phase: 'active', since: Date.now() })
      this.meter = setInterval(() => {
        let changed = false
        for (const l of this.links.values()) { const talking = l.up && !l.person.muted && l.peer.level() > .02; if (talking !== l.person.talking) { l.person = { ...l.person, talking }; changed = true } }
        if (changed) this.set({ people: this.people() })
      }, 400)
      void this.look()
    } catch (e) { void this.close(micProblem(e)) }
  }
  private hurry = () => { if (this.joined && !this.over) void this.look() }
  private async look() {
    if (this.polling) { this.pollAgain = true; return }
    this.polling = true
    if (this.timer) clearTimeout(this.timer)
    do {
      this.pollAgain = false
      try {
        const r = await post<{ people: { id: number; seq: number }[]; signals: Signal[] }>({ do: 'gpoll', id: this.view.id, after: this.after })
        if (this.over) return
        for (const [id, l] of this.links) if (!r.people.some(p => p.id === id && p.seq === l.seq)) this.drop(id)
        for (const p of r.people) {
          const l = this.links.get(p.id)
          // I came later, so I call them. A connection that does not come up is tried again a few times.
          if (p.seq < this.seq && (!l || (!l.up && Date.now() - l.at > 15_000 && l.n < 4))) void this.offer(p.id, p.seq, (l?.n ?? 0) + 1)
        }
        for (const s of r.signals) { this.after = Math.max(this.after, s.id); await this.take(s).catch(() => {}) }
        this.set({ people: [...this.people(), ...r.people.filter(p => !this.links.has(p.id)).map(p => ({ id: p.id, on: false, muted: false, talking: false }))] })
      } catch (e) { if (e instanceof ApiError && (e.status === 410 || e.status === 403)) { this.joined = false; this.polling = false; return void this.close('Call ended') } }
    } while (this.pollAgain && !this.over)
    this.polling = false
    if (!this.over) this.timer = setTimeout(() => void this.look(), [...this.links.values()].every(l => l.up) ? 5000 : 1500)
  }
  private link(id: number, seq: number, n: number, mine: boolean) {
    this.drop(id)
    const audio = new Audio(); audio.autoplay = true
    const l: Link = { seq, n, mine, at: Date.now(), up: false, audio, person: { id, on: false, muted: false, talking: false }, peer: new Peer(this.ice, this.mic!, {
      sound: s => { audio.srcObject = s; void audio.play().catch(() => {}) },
      screen: s => { if (this.links.get(id) !== l) return; if (s) this.set({ screen: { by: id, stream: s } }); else if (this.view.screen?.by === id) this.set({ screen: null }) },
      muted: muted => { l.person = { ...l.person, muted }; this.set({ people: this.people() }) },
      state: st => {
        if (this.links.get(id) !== l || this.over) return
        l.up = st === 'connected'; if (st === 'failed') l.at = 0
        l.person = { ...l.person, on: l.up }
        this.set({ people: this.people() })
        if (st === 'connected') { void l.peer.setScreen(this.screen?.getVideoTracks()[0] ?? null); l.peer.setMuted(this.view.muted) }
        if (st === 'failed') void this.look()
      },
    }) }
    this.links.set(id, l)
    return l
  }
  private drop(id: number) { const l = this.links.get(id); if (!l) return; l.peer.close(); l.audio.srcObject = null; this.links.delete(id); if (this.view.screen?.by === id) this.set({ screen: null }) }
  private async offer(id: number, seq: number, n: number) {
    const l = this.link(id, seq, n, true), me = this.engine.me.id
    try {
      const sealed = await this.engine.sealCall(this.conv(), await l.peer.offer(), this.aad(me, id, 'offer', this.seq, seq, n))
      if (this.links.get(id) === l) await post({ do: 'gsignal', id: this.view.id, to: id, kind: 'offer', seq: this.seq, toSeq: seq, n, sealed })
    } catch { l.at = Date.now() - 12_000 }
  }
  private async take(s: Signal) {
    if (s.toSeq !== this.seq) return // meant for an earlier visit of mine
    const me = this.engine.me.id, value = () => this.engine.openCall<RTCSessionDescriptionInit>(this.conv(), s.sealed, this.aad(s.from, me, s.kind, s.seq, this.seq, s.n))
    if (s.kind === 'offer') {
      const offer = await value(), l = this.link(s.from, s.seq, s.n, false)
      const sealed = await this.engine.sealCall(this.conv(), await l.peer.answer(offer), this.aad(me, s.from, 'answer', this.seq, s.seq, s.n))
      await post({ do: 'gsignal', id: this.view.id, to: s.from, kind: 'answer', seq: this.seq, toSeq: s.seq, n: s.n, sealed })
    } else {
      const l = this.links.get(s.from)
      if (l?.mine && l.seq === s.seq && l.n === s.n && l.peer.pc.signalingState === 'have-local-offer') await l.peer.accept(await value())
    }
  }
  mute() { const muted = !this.view.muted; this.mic?.getAudioTracks().forEach(t => { t.enabled = !muted }); for (const l of this.links.values()) l.peer.setMuted(muted); this.set({ muted }) }
  async share() {
    if (this.screen) return this.unshare()
    try {
      const s = await askScreen(), track = s.getVideoTracks()[0]
      if (this.over) { s.getTracks().forEach(t => t.stop()); return }
      track.contentHint = 'detail'; track.onended = () => void this.unshare()
      this.screen = s
      await Promise.all([...this.links.values()].map(l => l.peer.setScreen(track).catch(() => {})))
      this.set({ sharing: true, warn: '' })
    } catch (e) { this.set({ warn: screenProblem(e) }) }
  }
  private async unshare() { this.screen?.getTracks().forEach(t => { t.onended = null; t.stop() }); this.screen = null; await Promise.all([...this.links.values()].map(l => l.peer.setScreen(null).catch(() => {}))); if (!this.over) this.set({ sharing: false }) }
  private tell(id = this.view.id) { return post({ do: 'gleave', id }).catch(() => {}) }
  async close(note = 'You left the call') {
    if (this.over) return
    this.over = true
    window.removeEventListener('alpha12:callnote', this.hurry)
    if (this.timer) clearTimeout(this.timer)
    if (this.meter) clearInterval(this.meter)
    this.mic?.getTracks().forEach(t => t.stop()); this.screen?.getTracks().forEach(t => t.stop())
    for (const id of [...this.links.keys()]) this.drop(id)
    this.set({ phase: 'over', note, screen: null, sharing: false, people: [] })
    if (this.joined) await this.tell()
  }
  leave() { if (!this.over && this.joined) navigator.sendBeacon(url, new Blob([JSON.stringify({ do: 'gleave', id: this.view.id })], { type: 'application/json' })) }
}

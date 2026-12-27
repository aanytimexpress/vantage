'use client'
// One audio call in this browser: the microphone, the WebRTC connection and the check-ins with the server.
// Connection details are sealed with the chat's key before they leave (see lib/messages/calls.ts), and WebRTC
// encrypts the sound itself between the two browsers.
import { ApiError, api, type Conv, type Engine } from './client'

export type Incoming = { id: string; convId: string; from: number; name: string; avatarUrl: string | null; offer: { v: number; iv: string; ct: string } }
export type Phase = 'calling' | 'connecting' | 'active' | 'weak' | 'over'
export type CallView = { id: string; convId: string; out: boolean; phase: Phase; muted: boolean; since: number | null; note: string }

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

export class AudioCall {
  view: CallView
  private pc: RTCPeerConnection | null = null
  private mic: MediaStream | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  private limit: ReturnType<typeof setTimeout> | null = null
  private sent = false // the server knows this call
  private answered = false
  private over = false

  constructor(private engine: Engine, private conv: Conv, id: string, out: boolean, private onChange: (v: CallView) => void, private onSound: (s: MediaStream) => void) {
    this.view = { id, convId: conv.id, out, phase: out ? 'calling' : 'connecting', muted: false, since: null, note: '' }
    onChange(this.view)
    window.addEventListener('alpha12:callnote', this.hurry)
  }
  private set(change: Partial<CallView>) { this.view = { ...this.view, ...change }; this.onChange(this.view) }
  private aad(side: 'offer' | 'answer') { return `call|${this.conv.id}|${this.view.id}|${side}` }

  private async prepare() {
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') throw new Error('This browser can’t make calls.')
    const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    if (this.over) { mic.getTracks().forEach(t => t.stop()); return null }
    this.mic = mic
    const { iceServers } = await api<{ iceServers: RTCIceServer[] }>(url)
    if (this.over) return null
    const pc = new RTCPeerConnection({ iceServers })
    this.pc = pc
    mic.getTracks().forEach(t => pc.addTrack(t, mic))
    pc.ontrack = e => this.onSound(e.streams[0] ?? new MediaStream([e.track]))
    pc.onconnectionstatechange = () => {
      if (this.over) return
      if (pc.connectionState === 'connected') { if (this.limit) clearTimeout(this.limit); this.set({ phase: 'active', since: this.view.since ?? Date.now() }) }
      else if (pc.connectionState === 'disconnected') this.set({ phase: 'weak' })
      else if (pc.connectionState === 'failed') void this.fail()
    }
    return pc
  }
  // All network addresses go in one message, so a call needs one offer and one answer. Mostly under a second.
  private async described(pc: RTCPeerConnection) {
    if (pc.iceGatheringState !== 'complete') await new Promise<void>(done => {
      const t = setTimeout(done, 3000)
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done() } })
    })
    return { type: pc.localDescription!.type, sdp: pc.localDescription!.sdp }
  }

  async start() {
    try {
      const pc = await this.prepare()
      if (!pc) return
      await pc.setLocalDescription(await pc.createOffer())
      const offer = await this.engine.sealCall(this.conv, await this.described(pc), this.aad('offer'))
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
      const pc = await this.prepare()
      if (!pc) return
      await pc.setRemoteDescription(await this.engine.openCall<RTCSessionDescriptionInit>(this.conv, offer, this.aad('offer')))
      await pc.setLocalDescription(await pc.createAnswer())
      const answer = await this.engine.sealCall(this.conv, await this.described(pc), this.aad('answer'))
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
        if (s.answer && !this.answered && this.pc) {
          this.answered = true
          this.set({ phase: 'connecting' }); this.connecting()
          await this.pc.setRemoteDescription(await this.engine.openCall<RTCSessionDescriptionInit>(this.conv, s.answer, this.aad('answer')))
        }
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) { this.sent = false; return void this.close('Call ended') }
        if (!(e instanceof ApiError) && !(e instanceof TypeError)) return void this.close('The call could not be opened safely.')
      }
      if (!this.over) this.poll()
    }, wait)
  }

  mute() { const muted = !this.view.muted; this.mic?.getAudioTracks().forEach(t => { t.enabled = !muted }); this.set({ muted }) }
  private tell(failed = false) { return post({ do: 'end', id: this.view.id, failed }).catch(() => {}) }
  async close(note = 'Call ended', failed = false) {
    if (this.over) return
    this.over = true
    window.removeEventListener('alpha12:callnote', this.hurry)
    if (this.timer) clearTimeout(this.timer)
    if (this.limit) clearTimeout(this.limit)
    this.mic?.getTracks().forEach(t => t.stop())
    this.pc?.close()
    this.set({ phase: 'over', note })
    if (this.sent) await this.tell(failed)
  }
  // The page is going away: tell the other side without waiting.
  leave() {
    if (this.over || !this.sent) return
    navigator.sendBeacon(url, new Blob([JSON.stringify({ do: 'end', id: this.view.id })], { type: 'application/json' }))
  }
}
export const decline = (id: string) => post({ do: 'end', id }).catch(() => {})

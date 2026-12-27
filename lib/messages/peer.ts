'use client'
// One direct connection to one other browser: my microphone, their voice, and a screen either way. The place for a
// screen is agreed on at the start, so sharing begins and stops without connecting again. A small side channel
// (inside the same encrypted connection) says "my screen is on" and "my microphone is off".
type Sealable = { type: RTCSdpType; sdp: string }
export type PeerEvents = { sound: (s: MediaStream) => void; screen: (s: MediaStream | null) => void; state: (s: RTCPeerConnectionState) => void; muted?: (m: boolean) => void }

export const canShareScreen = () => typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function'
export const askScreen = () => navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: false })
export const askMic = () => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })

export class Peer {
  pc: RTCPeerConnection
  private ctl: RTCDataChannel
  private video: RTCRtpTransceiver | null = null
  private theirs: MediaStreamTrack | null = null
  private theirsOn = false
  private say: { screen: boolean; muted: boolean } = { screen: false, muted: false }
  constructor(iceServers: RTCIceServer[], private mic: MediaStream, private on: PeerEvents) {
    this.pc = new RTCPeerConnection({ iceServers })
    this.ctl = this.pc.createDataChannel('ctl', { negotiated: true, id: 0 })
    this.ctl.onopen = () => this.tell()
    this.ctl.onmessage = e => { try { const m = JSON.parse(String(e.data)) as { screen?: boolean; muted?: boolean }; this.theirsOn = !!m.screen; this.show(); this.on.muted?.(!!m.muted) } catch { /* not for us */ } }
    this.pc.ontrack = e => { if (e.track.kind === 'audio') this.on.sound(new MediaStream([e.track])); else { this.theirs = e.track; this.show() } }
    this.pc.onconnectionstatechange = () => this.on.state(this.pc.connectionState)
  }
  private show() { this.on.screen(this.theirsOn && this.theirs ? new MediaStream([this.theirs]) : null) }
  private tell() { if (this.ctl.readyState === 'open') this.ctl.send(JSON.stringify(this.say)) }
  private addMic() { this.mic.getTracks().forEach(t => this.pc.addTrack(t, this.mic)) }
  // All network addresses go in one message, so a connection needs one offer and one answer. Mostly under a second.
  private async described(): Promise<Sealable> {
    const pc = this.pc
    if (pc.iceGatheringState !== 'complete') await new Promise<void>(done => {
      let t = setTimeout(done, 3000), found = false
      // once the address on the internet is known, the rest (a relay, if there is one) gets one more second
      pc.addEventListener('icecandidate', e => { if (!found && e.candidate?.type === 'srflx') { found = true; clearTimeout(t); t = setTimeout(done, 1000) } })
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done() } })
    })
    return { type: pc.localDescription!.type, sdp: pc.localDescription!.sdp }
  }
  async offer() {
    this.addMic()
    this.video = this.pc.addTransceiver('video', { direction: 'sendrecv' })
    await this.pc.setLocalDescription(await this.pc.createOffer())
    return this.described()
  }
  async answer(offer: RTCSessionDescriptionInit) {
    await this.pc.setRemoteDescription(offer)
    this.addMic()
    this.video = this.pc.getTransceivers().find(t => t.receiver.track.kind === 'video') ?? null
    if (this.video) this.video.direction = 'sendrecv'
    await this.pc.setLocalDescription(await this.pc.createAnswer())
    return this.described()
  }
  accept(answer: RTCSessionDescriptionInit) { return this.pc.setRemoteDescription(answer) }
  async setScreen(track: MediaStreamTrack | null) {
    if (this.video) {
      await this.video.sender.replaceTrack(track)
      if (track) try { const p = this.video.sender.getParameters(); for (const e of p.encodings ?? []) e.maxBitrate = 2_500_000; await this.video.sender.setParameters(p) } catch { /* the browser decides */ }
    }
    this.say.screen = !!track; this.tell()
  }
  setMuted(m: boolean) { this.say.muted = m; this.tell() }
  // How loud they are right now, 0 to 1.
  level() { const r = this.pc.getReceivers().find(x => x.track.kind === 'audio'); return r?.getSynchronizationSources?.()[0]?.audioLevel ?? 0 }
  close() { this.ctl.onmessage = null; this.pc.ontrack = null; this.pc.onconnectionstatechange = null; this.pc.close() }
}

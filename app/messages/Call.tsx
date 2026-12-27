'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Lock } from '@/components/icons/Lock'
import { Mic } from '@/components/icons/Mic'
import { MicOff } from '@/components/icons/MicOff'
import { Phone } from '@/components/icons/Phone'
import { PhoneOff } from '@/components/icons/PhoneOff'
import { AudioCall, decline, type CallView, type Incoming } from '@/lib/messages/call'
import type { Conv, Engine } from '@/lib/messages/client'

export const clock = (s: number) => `${s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}` : Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`

// Ring tones made in the browser (no sound files): a warm double ring for the person called, a soft beep for the caller.
function ring(kind: 'in' | 'out') {
  let ctx: AudioContext
  try { ctx = new AudioContext() } catch { return () => {} }
  const tone = (f: number, at: number, len: number, vol: number) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at
    o.type = 'sine'; o.frequency.value = f
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .03); g.gain.setValueAtTime(vol, t + len - .06); g.gain.linearRampToValueAtTime(0, t + len)
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + .02)
  }
  const play = () => {
    void ctx.resume().catch(() => {})
    if (ctx.state !== 'running') return
    if (kind === 'out') { tone(425, 0, 1, .05); return }
    for (const at of [0, .55]) { tone(659, at, .2, .16); tone(880, at + .2, .24, .16) }
  }
  play()
  const first = setTimeout(play, 250), every = setInterval(play, kind === 'out' ? 3500 : 2200)
  return () => { clearTimeout(first); clearInterval(every); void ctx.close().catch(() => {}) }
}

// Calls for the whole chat page: `incoming` comes from the chat's own polling.
export function useCalls({ engine, convs, incoming, quiet }: { engine: Engine; convs: Conv[]; incoming: Incoming | null; quiet: (convId: string) => boolean }) {
  const [view, setView] = useState<CallView | null>(null)
  const [done, setDone] = useState<string[]>([]) // calls I declined or finished, so a late poll doesn't ring again
  const call = useRef<AudioCall | null>(null)
  const sound = useRef<HTMLAudioElement>(null)
  const busy = !!view && view.phase !== 'over'
  const ringing = incoming && !busy && !done.includes(incoming.id) ? incoming : null
  const ringId = ringing?.id, ringConv = ringing?.convId, ringName = ringing?.name

  const make = useCallback((conv: Conv, id: string, out: boolean) => {
    const c: AudioCall = new AudioCall(engine, conv, id, out, v => { if (!call.current || call.current.view.id === v.id) setView(v) }, s => { const el = sound.current; if (el) { el.srcObject = s; void el.play().catch(() => {}) } })
    call.current = c; setView(c.view)
    return c
  }, [engine])
  const start = (conv: Conv) => { if (busy || ringing) return; const id = crypto.randomUUID(); setDone(d => [...d, id]); void make(conv, id, true).start() }
  const accept = () => {
    if (!ringing) return
    const conv = convs.find(c => c.id === ringing.convId)
    if (!conv) return
    setDone(d => [...d, ringing.id]); void make(conv, ringing.id, false).accept(ringing.offer)
  }
  const refuse = () => { if (ringing) { setDone(d => [...d, ringing.id]); void decline(ringing.id) } }

  // the result stays on screen for a moment, longer when there is something to read
  useEffect(() => {
    if (view?.phase !== 'over') return
    const t = setTimeout(() => { setView(null); call.current = null }, view.note.length > 30 ? 12_000 : 2500)
    return () => clearTimeout(t)
  }, [view?.phase, view?.note, view?.id])

  // Ringing. With the site open in several tabs, only one of them makes the sound.
  const quietRing = ringConv ? quiet(ringConv) : false
  useEffect(() => {
    if (!ringId) return
    let stop = () => {}, over = false, free = () => {}
    const go = () => { if (!over && !quietRing) stop = ring('in') }
    if (navigator.locks) void navigator.locks.request('alpha12-ring', () => { if (over) return; go(); return new Promise<void>(r => { free = r }) }).catch(() => {}); else go()
    return () => {
      over = true; stop(); free()
      // take the "is calling" notification away once it was answered or stopped
      void navigator.serviceWorker?.getRegistration('/').then(r => r?.getNotifications({ tag: `call-${ringId}` })).then(l => l?.forEach(n => { if (n.data?.call === 'ringing') n.close() })).catch(() => {})
    }
  }, [ringId, quietRing])
  const calling = view?.phase === 'calling'
  useEffect(() => { if (calling) return ring('out') }, [calling])

  // the popup around this frame opens itself when it rings and shows that a call is running
  const outside = ringId ? 'ringing' : busy ? 'busy' : 'none'
  useEffect(() => { if (window.parent !== window) window.parent.postMessage({ type: 'alpha12:callstate', state: outside, name: ringName ?? '' }, window.location.origin) }, [outside, ringName])

  // leaving the page ends the call, so ask first
  useEffect(() => {
    if (!busy) return
    const ask = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    const gone = () => call.current?.leave()
    window.addEventListener('beforeunload', ask); window.addEventListener('pagehide', gone)
    return () => { window.removeEventListener('beforeunload', ask); window.removeEventListener('pagehide', gone) }
  }, [busy])
  useEffect(() => () => { void call.current?.close() }, [])

  return { view, busy, ringing, start, accept, refuse, mute: () => call.current?.mute(), end: () => { if (view?.phase === 'over') { setView(null); call.current = null } else void call.current?.close(view?.phase === 'calling' ? 'Call cancelled' : 'Call ended') }, sound }
}

export function CallLayer({ calls, name, photo }: { calls: ReturnType<typeof useCalls>; name: string; photo: React.ReactNode }) {
  const { view, ringing } = calls
  const [now, setNow] = useState(Date.now())
  useEffect(() => { if (!view?.since || view.phase === 'over') return; setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [view?.since, view?.phase])
  const time = view?.since ? clock(Math.max(0, (now - view.since) / 1000)) : ''
  return <>
    <audio ref={calls.sound} autoPlay hidden />
    {ringing ? <div className="mx-ring" role="alertdialog" aria-label={`${name} is calling`}><div className="mx-ring-card">
      <span className="mx-ring-photo">{photo}</span>
      <strong>{name}</strong>
      <em>is calling you</em>
      <div className="mx-ring-btns">
        <button className="no" onClick={calls.refuse}><i><PhoneOff size={24} /></i>Decline</button>
        <button className="yes" onClick={calls.accept}><i><Phone size={24} /></i>Accept</button>
      </div>
      <small><Lock size={11} /> Encrypted audio call</small>
    </div></div>
      : view && view.phase === 'calling' ? <div className="mx-ring" role="dialog" aria-label={`Calling ${name}`}><div className="mx-ring-card">
        <span className="mx-ring-photo">{photo}</span>
        <strong>{name}</strong>
        <em>Calling…</em>
        <div className="mx-ring-btns"><button className="no" onClick={calls.end}><i><PhoneOff size={24} /></i>Cancel</button></div>
        <small><Lock size={11} /> Encrypted audio call</small>
      </div></div>
        : view ? <div className={`mx-callbar ${view.phase}`} role="status">
          <span className="mx-callbar-name"><strong>{name}</strong><em>{view.phase === 'over' ? view.note : view.phase === 'connecting' ? 'Connecting…' : view.phase === 'weak' ? 'Weak connection…' : `${time}${view.muted ? ' · your mic is off' : ''}`}</em></span>
          {view.phase === 'over' ? <button className="mx-callbar-close" onClick={calls.end}>Close</button> : <>
            <button className={view.muted ? 'off' : ''} onClick={calls.mute} aria-pressed={view.muted} title={view.muted ? 'Turn my microphone on' : 'Mute my microphone'}>{view.muted ? <MicOff size={19} /> : <Mic size={19} />}</button>
            <button className="end" onClick={calls.end} title="End call"><PhoneOff size={19} /></button>
          </>}
        </div> : null}
  </>
}

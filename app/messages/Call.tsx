'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { parentOrigin } from '@/lib/chat-origin'
import { Lock } from '@/components/icons/Lock'
import { Mic } from '@/components/icons/Mic'
import { MicOff } from '@/components/icons/MicOff'
import { Phone } from '@/components/icons/Phone'
import { PhoneOff } from '@/components/icons/PhoneOff'
import { Maximize2 } from '@/components/icons/Maximize2'
import { Screen } from '@/components/icons/chat'
import { AudioCall, GroupCall, decline, type AnyCall, type CallView, type GroupInfo, type Incoming } from '@/lib/messages/call'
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
type Ringing = { id: string; convId: string; name: string; avatarUrl: string | null; group: boolean; direct?: Incoming }
export function useCalls({ engine, convs, incoming, groups, quiet }: { engine: Engine; convs: Conv[]; incoming: Incoming | null; groups: GroupInfo[]; quiet: (convId: string) => boolean }) {
  const [view, setView] = useState<CallView | null>(null)
  const [done, setDone] = useState<string[]>([]) // calls I declined or finished, so a late poll doesn't ring again
  const call = useRef<AnyCall | null>(null)
  const latest = useRef(convs); latest.current = convs
  const sound = useRef<HTMLAudioElement>(null)
  const busy = !!view && view.phase !== 'over'
  const groupRing = groups.find(g => g.ring && !done.includes(g.id))
  const ringing: Ringing | null = busy ? null : incoming && !done.includes(incoming.id) ? { ...incoming, group: false, direct: incoming } : groupRing ? { id: groupRing.id, convId: groupRing.convId, name: groupRing.name, avatarUrl: null, group: true } : null
  const ringId = ringing?.id, ringConv = ringing?.convId, ringName = ringing?.name

  const make = useCallback((conv: Conv, id: string, out: boolean) => {
    const c: AudioCall = new AudioCall(engine, conv, id, out, v => { if (!call.current || call.current.view.id === v.id) setView(v) }, s => { const el = sound.current; if (el) { el.srcObject = s; void el.play().catch(() => {}) } })
    call.current = c; setView(c.view)
    return c
  }, [engine])
  // Starts the group's call, or joins the one that is running (the server decides which).
  const joinGroup = (conv: Conv, out: boolean, id: string = crypto.randomUUID()) => {
    const known = groups.find(g => g.convId === conv.id)?.id ?? id
    setDone(d => [...d, known])
    const c: GroupCall = new GroupCall(engine, () => latest.current.find(x => x.id === conv.id) ?? conv, known, out, v => { if (!call.current || call.current === c || call.current.view.phase === 'over') setView(v) })
    call.current = c; setView(c.view); void c.join()
  }
  const start = (conv: Conv) => { if (busy) return; if (conv.type === 'group') { joinGroup(conv, true); return } if (ringing) return; const id = crypto.randomUUID(); setDone(d => [...d, id]); void make(conv, id, true).start() }
  const accept = () => {
    if (!ringing) return
    const conv = convs.find(c => c.id === ringing.convId)
    if (!conv) return
    if (!ringing.direct) { joinGroup(conv, false, ringing.id); return }
    setDone(d => [...d, ringing.id]); void make(conv, ringing.id, false).accept(ringing.direct.offer)
  }
  // saying no to a group call only stops it ringing here: the others go on
  const refuse = () => { if (ringing) { setDone(d => [...d, ringing.id]); if (ringing.direct) void decline(ringing.id) } }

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
  useEffect(() => { if (window.parent !== window) window.parent.postMessage({ type: 'alpha12:callstate', state: outside, name: ringName ?? '' }, parentOrigin()) }, [outside, ringName])

  // leaving the page ends the call, so ask first
  useEffect(() => {
    if (!busy) return
    const ask = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    const gone = () => call.current?.leave()
    window.addEventListener('beforeunload', ask); window.addEventListener('pagehide', gone)
    return () => { window.removeEventListener('beforeunload', ask); window.removeEventListener('pagehide', gone) }
  }, [busy])
  useEffect(() => () => { void call.current?.close() }, [])

  return { view, busy, ringing, start, accept, refuse, mute: () => call.current?.mute(), share: () => void call.current?.share(), end: () => { if (view?.phase === 'over') { setView(null); call.current = null } else void call.current?.close(view?.group ? 'You left the call' : view?.phase === 'calling' ? 'Call cancelled' : 'Call ended') }, sound }
}

export function CallLayer({ calls, name, photo, nameOf, faceOf }: { calls: ReturnType<typeof useCalls>; name: string; photo: React.ReactNode; nameOf: (id: number) => string; faceOf: (id: number) => React.ReactNode }) {
  const { view, ringing } = calls
  const [now, setNow] = useState(Date.now())
  useEffect(() => { if (!view?.since || view.phase === 'over') return; setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [view?.since, view?.phase])
  const time = view?.since ? clock(Math.max(0, (now - view.since) / 1000)) : ''
  return <>
    <audio ref={calls.sound} autoPlay hidden />
    {ringing ? <div className="mx-ring" role="alertdialog" aria-label={`${name} is calling`}><div className="mx-ring-card">
      <span className="mx-ring-photo">{photo}</span>
      <strong>{name}</strong>
      <em>{ringing.group ? `${ringing.name} started a group call` : 'is calling you'}</em>
      <div className="mx-ring-btns">
        <button className="no" onClick={calls.refuse}><i><PhoneOff size={24} /></i>{ringing.group ? 'Not now' : 'Decline'}</button>
        <button className="yes" onClick={calls.accept}><i><Phone size={24} /></i>{ringing.group ? 'Join' : 'Accept'}</button>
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
          <span className="mx-callbar-name"><strong>{name}</strong><em>{view.phase === 'over' ? view.note : view.phase === 'connecting' ? 'Connecting…' : view.phase === 'weak' ? 'Weak connection…' : view.warn || `${view.group ? view.people.length ? `${view.people.length + 1} people · ` : 'Waiting for others to join · ' : ''}${time}${view.muted ? ' · your mic is off' : ''}${view.sharing ? ' · sharing your screen' : ''}`}</em></span>
          {view.phase === 'over' ? <button className="mx-callbar-close" onClick={calls.end}>Close</button> : <>
            {view.canShare && <button className={`share${view.sharing ? ' off' : ''}`} onClick={calls.share} aria-pressed={view.sharing} title={view.sharing ? 'Stop sharing my screen' : 'Share my screen'}><Screen size={19} /></button>}
            <button className={`mic${view.muted ? ' off' : ''}`} onClick={calls.mute} aria-pressed={view.muted} title={view.muted ? 'Turn my microphone on' : 'Mute my microphone'}>{view.muted ? <MicOff size={19} /> : <Mic size={19} />}</button>
            <button className="end" onClick={calls.end} title={view.group ? 'Leave the call' : 'End call'}><PhoneOff size={19} /></button>
          </>}
          {view.phase !== 'over' && (view.people.length > 0 || view.screen) && <div className="mx-stage">
            {view.screen && <ScreenView key={view.screen.stream.id} stream={view.screen.stream} name={nameOf(view.screen.by)} />}
            {view.people.length > 0 && <ul>{view.people.map(p => <li key={p.id} className={p.talking ? 'talking' : ''}>{faceOf(p.id)}<span>{nameOf(p.id)}</span>{!p.on ? <em>Connecting…</em> : p.muted ? <MicOff size={14} /> : null}</li>)}</ul>}
          </div>}
        </div> : null}
  </>
}

function ScreenView({ stream, name }: { stream: MediaStream; name: string }) {
  const el = useRef<HTMLVideoElement>(null)
  useEffect(() => { if (el.current) { el.current.srcObject = stream; void el.current.play().catch(() => {}) } }, [stream])
  return <figure className="mx-screen">
    <video ref={el} autoPlay playsInline muted onDoubleClick={() => void el.current?.requestFullscreen?.().catch(() => {})} />
    <figcaption>{name}’s screen<button onClick={() => void el.current?.requestFullscreen?.().catch(() => {})}><Maximize2 size={14} /> Full screen</button></figcaption>
  </figure>
}

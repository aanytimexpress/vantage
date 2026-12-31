'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ArrowLeft } from '@/components/icons/ArrowLeft'
import { Maximize2 } from '@/components/icons/Maximize2'
import { Settings2 } from '@/components/icons/Settings2'
import { MessageCircle } from '@/components/icons/MessageCircle'
import { Minimize2 } from '@/components/icons/Minimize2'
import { Phone } from '@/components/icons/Phone'
import { Minus } from '@/components/icons/Minus'
import { turnOnPush } from '@/components/PushPrompt'
import { CHAT_ORIGIN, chatFrameUrl, frameOrigin } from '@/lib/chat-origin'
import { forgetOldChatKeys } from '@/lib/chat-cleanup'

// ALPHA 12 as a chat popup at the bottom right of every page, like Messenger on Facebook. It opens again each
// time someone comes to the site (closing it only hides it until the next visit), can be made full screen,
// or shrunk to a round button (there is no close; the owner wants it always at hand). The chat itself runs in a frame (app/messages/embed), the same page as
// /messages without the site around it. Visitors who aren't signed in get the round button, which asks them to sign in.
type View = 'open' | 'full' | 'min' | 'closed'
const KEY = 'alpha12-dock'
const HIDDEN = ['/messages', '/login', '/register', '/admin']

export default function MessagesDock() {
  const path = usePathname() ?? ''
  const [ready, setReady] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [unread, setUnread] = useState(0)
  const [view, setView] = useState<View>('min')
  const [loaded, setLoaded] = useState(false)
  const [left, setLeft] = useState(false)
  const [inCall, setInCall] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  const before = useRef<View>('open') // what the chat was before it went full screen: Back returns to that
  const hidden = HIDDEN.some(p => path === p || path.startsWith(p + '/'))

  useEffect(() => {
    if (hidden) return
    let stop = false
    const load = (first: boolean) => fetch('/api/messages/unread', { cache: 'no-store' }).then(r => r.json()).then(d => {
      if (stop) return
      setSignedIn(!!d.signedIn); setUnread(Number(d.unread) || 0); setLeft(d.side === 'left')
      window.dispatchEvent(new CustomEvent('alpha12:unread', { detail: Number(d.unread) || 0 }))
      // someone is calling and the chat isn't loaded yet: open it, it rings by itself
      if (d.ringing) { setLoaded(true); setView(v => v === 'full' ? v : 'open') }
      if (first) {
        let saved: string | null = null
        try { saved = sessionStorage.getItem(KEY) } catch { /* private mode */ }
        if (!d.ringing) setView(saved === 'closed' || saved === 'min' ? 'min' : d.signedIn && d.popup !== false ? 'open' : 'min')
        setReady(true)
      }
    }).catch(() => {})
    load(true)
    const t = setInterval(() => { if (!document.hidden) load(false) }, 30_000)
    // a call's push reached this browser (public/push-sw.js): look right away
    const pushed = (e: MessageEvent) => { const d = e.data as { type?: string; open?: boolean } | null; if (d?.type === 'alpha12:call') { if (d.open) { setLoaded(true); setView(v => v === 'full' ? v : 'open') } load(false) } }
    navigator.serviceWorker?.addEventListener('message', pushed)
    return () => { stop = true; clearInterval(t); navigator.serviceWorker?.removeEventListener('message', pushed) }
  }, [hidden])

  // the chat loads after the page itself has finished loading, so the page shows first
  useEffect(() => {
    if (view !== 'open' && view !== 'full') return
    if (view === 'full' || document.readyState === 'complete' && performance.now() > 4000) { setLoaded(true); return }
    let done = false
    const go = () => { if (!done) { done = true; setLoaded(true) } }
    const later = () => { const w = window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }; if (w.requestIdleCallback) w.requestIdleCallback(go, { timeout: 2500 }); else setTimeout(go, 1200) }
    if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true })
    return () => { done = true; window.removeEventListener('load', later) }
  }, [view])
  // With the chat on its own address, this site no longer keeps any chat keys or copies: remove what older visits left.
  useEffect(() => { if (CHAT_ORIGIN) forgetOldChatKeys() }, [])
  // The chat frame can't ask for notifications itself (browsers don't let a frame from another address), so it asks here.
  useEffect(() => {
    const on = (e: MessageEvent) => { if (CHAT_ORIGIN && e.origin === CHAT_ORIGIN && e.source === frame.current?.contentWindow && (e.data as { type?: string })?.type === 'alpha12:push') void turnOnPush() }
    window.addEventListener('message', on)
    return () => window.removeEventListener('message', on)
  }, [])
  // The chat inside the frame says when it rings (open the popup, say so in the tab's title) and when a call is running.
  useEffect(() => {
    let title = ''
    const back = () => { if (title) { document.title = title; title = '' } }
    const on = (e: MessageEvent) => {
      const d = e.data as { type?: string; state?: string; name?: string } | null
      if (e.origin !== frameOrigin() || !frame.current || e.source !== frame.current.contentWindow || d?.type !== 'alpha12:callstate') return
      setInCall(d.state === 'busy')
      if (d.state === 'ringing') { setView(v => v === 'full' ? v : 'open'); if (!title) { title = document.title; document.title = `📞 ${d.name} is calling` } } else back()
    }
    window.addEventListener('message', on)
    return () => { window.removeEventListener('message', on); back() }
  }, [])
  // the header's ALPHA 12 link opens this popup full screen instead of loading another page
  useEffect(() => {
    const w = window as unknown as { __alpha12Dock?: boolean }
    w.__alpha12Dock = ready && signedIn && !hidden
    const open = () => { setView(v => { if (v !== 'full') before.current = v; return 'full' }); try { sessionStorage.removeItem(KEY) } catch { /* private mode */ } }
    window.addEventListener('alpha12:open', open)
    return () => { window.removeEventListener('alpha12:open', open); w.__alpha12Dock = false }
  }, [ready, signedIn, hidden])
  useEffect(() => {
    if (view !== 'full') return
    // Full screen covers the site, so every usual way out works: the Back button, Esc (also from inside the chat's
    // frame) and the browser's own back button, which gets one history entry of its own here.
    const leave = () => setView(before.current)
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') leave() }
    const fromChat = (e: MessageEvent) => { if (e.origin === frameOrigin() && e.source === frame.current?.contentWindow && (e.data as { type?: string })?.type === 'alpha12:back') leave() }
    let popped = false
    const pop = () => { popped = true; leave() }
    window.history.pushState({ ...window.history.state, alpha12: true }, '')
    window.addEventListener('keydown', key)
    window.addEventListener('message', fromChat)
    window.addEventListener('popstate', pop)
    const root = document.documentElement, scroll = root.style.overflow
    root.style.overflow = 'hidden' // no second scrollbar from the page behind
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('message', fromChat)
      window.removeEventListener('popstate', pop)
      root.style.overflow = scroll
      if (!popped && window.history.state?.alpha12) window.history.back()
    }
  }, [view])

  const go = (v: View) => { if (v === 'full' && view !== 'full') before.current = view; setView(v); try { if (v === 'closed' || v === 'min') sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY) } catch { /* private mode */ } }

  if (hidden || !ready || (view === 'closed' && !loaded)) return null
  const showPanel = view === 'open' || view === 'full'
  return <>
    {!showPanel && view !== 'closed' && <div className={`md-bubble-wrap${left ? ' left' : ''}${unread ? ' has-unread' : ''}${inCall ? ' in-call' : ''}`}>
      <span className="md-bubble-label">{inCall ? 'In a call' : 'ALPHA 12'}</span>
      <button className="md-bubble" onClick={() => go('open')} aria-label={unread ? `ALPHA 12, ${unread} unread` : 'Open ALPHA 12'} title="ALPHA 12">
        {inCall ? <Phone size={26} /> : <MessageCircle size={26} />}{unread > 0 && <b>{unread > 99 ? '99+' : unread}</b>}
      </button>
    </div>}
    {(showPanel || loaded) && <section className={`md-panel${view === 'full' ? ' full' : ''}${left ? ' left' : ''}`} hidden={!showPanel} aria-label="ALPHA 12">
      <header className="md-head">
        {view === 'full' && <button className="md-back" onClick={() => go(before.current)} title="Back to the site (Esc)"><ArrowLeft size={17} />Back to site</button>}
        <button className="md-gear" onClick={() => { if (signedIn) { if (!loaded) setLoaded(true); frame.current?.contentWindow?.postMessage({ type: 'alpha12:settings' }, frameOrigin()) } else window.location.href = '/login?next=/messages' }} aria-label="ALPHA 12 settings" title="Settings"><Settings2 size={17} /></button>
        <strong>ALPHA 12</strong>
        <span className="md-lock">encrypted</span>
        <button onClick={() => go(view === 'full' ? 'open' : 'full')} aria-label={view === 'full' ? 'Exit full screen' : 'Full screen'} title={view === 'full' ? 'Exit full screen' : 'Full screen'}>{view === 'full' ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>
        <button onClick={() => go('min')} aria-label="Minimise" title="Minimise"><Minus size={17} /></button>
      </header>
      {signedIn
        ? !loaded ? <div className="md-guest"><span className="md-loading" /></div> : <iframe ref={frame} className="md-frame" src={CHAT_ORIGIN ? chatFrameUrl() : '/messages/embed'} title="ALPHA 12 chats" allow="microphone; autoplay; display-capture; fullscreen; publickey-credentials-get; publickey-credentials-create; clipboard-write" />
        : <div className="md-guest" lang="bn">
            <MessageCircle size={40} />
            <h3>ALPHA 12</h3>
            <p>সাইটের যেকোনো ইউজারের সাথে এনক্রিপ্টেড চ্যাট। ব্যবহার করতে সাইন ইন করুন।</p>
            <a className="btn primary" href="/login?next=/messages">সাইন ইন করুন</a>
          </div>}
    </section>}
  </>
}

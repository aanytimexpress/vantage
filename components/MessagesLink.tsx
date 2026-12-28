'use client'

import { useEffect, useState } from 'react'
import { MessageCircle } from '@/components/icons/MessageCircle'

// ALPHA 12 in the header, for everyone (a visitor is sent to sign in first), with the unread count. A plain link (full page load) on purpose: see AdSenseScript.
export default function MessagesLink({ active, signedIn }: { active: boolean; signedIn: boolean }) {
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    if (active) return
    // On pages with the chat popup, the popup already asks for the count and passes it on; elsewhere ask here.
    const onCount = (e: Event) => setUnread(Number((e as CustomEvent<number>).detail) || 0)
    window.addEventListener('alpha12:unread', onCount)
    let stop = false
    const popupHere = !/^\/(login|register|admin)(\/|$)/.test(window.location.pathname)
    const load = () => fetch('/api/messages/unread', { cache: 'no-store' }).then(r => r.json()).then(d => { if (!stop) setUnread(Number(d.unread) || 0) }).catch(() => {})
    const t = popupHere || !signedIn ? 0 : (load(), window.setInterval(() => { if (!document.hidden) load() }, 30_000))
    return () => { stop = true; window.removeEventListener('alpha12:unread', onCount); if (t) clearInterval(t) }
  }, [active, signedIn])
  const open = (e: React.MouseEvent) => {
    if ((window as unknown as { __alpha12Dock?: boolean }).__alpha12Dock && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); window.dispatchEvent(new Event('alpha12:open')) }
  }
  return <a href="/messages" onClick={open} className={`gnav-alpha12${active ? ' on' : ''}`} aria-label={unread ? `ALPHA 12, ${unread} unread` : 'ALPHA 12'} title="ALPHA 12">
    <MessageCircle size={17} /><span>ALPHA 12</span>{unread > 0 && !active && <b>{unread > 99 ? '99+' : unread}</b>}
  </a>
}

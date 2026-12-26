'use client'

import { useEffect, useState } from 'react'
import { MessageCircle } from '@/components/icons'

// Messages in the header, with the unread count. A plain link (full page load) on purpose: see AdSenseScript.
export default function MessagesLink({ active }: { active: boolean }) {
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    if (active) return
    let stop = false
    const load = () => fetch('/api/messages/unread', { cache: 'no-store' }).then(r => r.json()).then(d => { if (!stop) setUnread(Number(d.unread) || 0) }).catch(() => {})
    load()
    const t = setInterval(() => { if (!document.hidden) load() }, 30_000)
    return () => { stop = true; clearInterval(t) }
  }, [active])
  const open = (e: React.MouseEvent) => {
    if ((window as unknown as { __alpha12Dock?: boolean }).__alpha12Dock && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); window.dispatchEvent(new Event('alpha12:open')) }
  }
  return <a href="/messages" onClick={open} className={`gnav-msg${active ? ' on' : ''}`} aria-label={unread ? `ALPHA 12, ${unread} unread` : 'ALPHA 12'} title="ALPHA 12">
    <MessageCircle size={19} />{unread > 0 && !active && <b>{unread > 99 ? '99+' : unread}</b>}
  </a>
}

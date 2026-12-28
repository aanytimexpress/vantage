'use client'

import { useEffect, useRef, useState } from 'react'

type Online = { id: number; name: string; role: string; avatarUrl: string | null; page: string | null }
// The page someone is on, in the words of the menu.
const PAGES: [string, string][] = [['/messages', 'ALPHA 12'], ['/metadata', 'Metadata'], ['/batch', 'Batch'], ['/file-review', 'File review'], ['/work-hours', 'Team hours'], ['/my-hours', 'My hours'],
  ['/tools/black-and-white-converter', 'Black & White'], ['/tools', 'Tools'], ['/scripts', 'Scripts'], ['/extensions', 'Extensions'], ['/software-library', 'Scripts and extensions'], ['/guides', 'Guides'], ['/dashboard', 'Dashboard'], ['/admin', 'Admin panel'], ['/profile', 'Profile'], ['/notifications', 'Notifications']]
const pageName = (page: string | null) => !page || page === '/' ? 'Home' : PAGES.find(([path]) => page === path || page.startsWith(path + '/'))?.[1] ?? 'On the site'
const COLORS = ['#4f46e5', '#db2777', '#0e7490', '#b45309', '#15803d', '#7c3aed', '#be123c']
const initialsOf = (name: string) => name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'

export function Face({ name, avatarUrl, size = 28, color }: { name: string; avatarUrl: string | null; size?: number; color?: string }) {
  const [broken, setBroken] = useState(false)
  return avatarUrl && !broken
    ? <img className="face" src={avatarUrl} alt="" width={size} height={size} referrerPolicy="no-referrer" onError={() => setBroken(true)} style={{ width: size, height: size }} />
    : <span className="face" style={{ width: size, height: size, fontSize: size * 0.4, background: color }} aria-hidden="true">{initialsOf(name)}</span>
}

// Who is on the site right now, in the header. Every tab pings every 25 seconds. Signed-in people see faces and can
// open the list; visitors only see how many are online (the server never sends them names).
export default function LiveUsers() {
  const [users, setUsers] = useState<Online[]>([])
  const [guests, setGuests] = useState(0)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let guestId = ''
    try {
      guestId = localStorage.getItem('jb-guest') ?? ''
      if (!guestId) { guestId = crypto.randomUUID(); localStorage.setItem('jb-guest', guestId) }
    } catch { guestId = Math.random().toString(36).slice(2, 14) }
    const ping = () => {
      if (document.visibilityState === 'hidden') return
      fetch('/api/presence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guestId, page: window.location.pathname }) })
        .then(r => r.json()).then(d => { setUsers(d.users ?? []); setGuests(d.guests ?? 0) }).catch(() => {})
    }
    ping()
    const timer = window.setInterval(ping, 25000)
    document.addEventListener('visibilitychange', ping)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', ping) }
  }, [])
  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false) }
    const esc = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  if (!users.length) return guests ? <span className="live-btn live-plain"><span className="live-dot" aria-hidden="true" /><span className="live-count">{guests}<span className="live-word"> online</span></span></span> : null
  const color = (id: number) => COLORS[id % COLORS.length]
  return <div className="live" ref={box}>
    <button className="live-btn" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="dialog" aria-label={`${users.length} online now. Show who.`}>
      <span className="live-dot" aria-hidden="true" />
      <span className="live-faces" aria-hidden="true">{users.slice(0, 3).map(u => <Face key={u.id} name={u.name} avatarUrl={u.avatarUrl} size={26} color={color(u.id)} />)}</span>
      <span className="live-count">{users.length}<span className="live-word"> online</span></span>
    </button>
    {open && <div className="live-menu" role="dialog" aria-label="Online now">
      <p className="live-title"><span className="live-dot" aria-hidden="true" /> Online now</p>
      <ul>{users.map(u => <li key={u.id}><span className="live-face"><Face name={u.name} avatarUrl={u.avatarUrl} size={36} color={color(u.id)} /></span><div><strong>{u.name}</strong><span>{pageName(u.page)}</span></div></li>)}</ul>
      {guests > 0 && <p className="live-guests">{guests} {guests === 1 ? 'guest' : 'guests'}</p>}
    </div>}
  </div>
}

'use client'

import { useEffect, useState } from 'react'

type Online = { id: number; name: string; role: string; avatarUrl: string | null; page: string | null }
// The page someone is on, in the words of the menu.
const PAGES: [string, string][] = [['/messages', 'ALPHA 12'], ['/metadata', 'Metadata'], ['/batch', 'Batch'], ['/file-review', 'File review'], ['/work-hours', 'Team hours'], ['/my-hours', 'My hours'],
  ['/tools/black-and-white-converter', 'Black & White'], ['/tools', 'Tools'], ['/scripts', 'Scripts'], ['/extensions', 'Extensions'], ['/software-library', 'Scripts and extensions'], ['/guides', 'Guides'], ['/about-me', 'About me'], ['/dashboard', 'Dashboard'], ['/admin', 'Admin panel'], ['/profile', 'Profile'], ['/notifications', 'Notifications']]
const pageName = (page: string | null) => !page || page === '/' ? 'Home' : PAGES.find(([path]) => page === path || page.startsWith(path + '/'))?.[1] ?? 'On the site'
const COLORS = ['#4f46e5', '#db2777', '#0e7490', '#b45309', '#15803d', '#7c3aed', '#be123c']
const initialsOf = (name: string) => name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'

export function Face({ name, avatarUrl, size = 28, color }: { name: string; avatarUrl: string | null; size?: number; color?: string }) {
  const [broken, setBroken] = useState(false)
  return avatarUrl && !broken
    ? <img className="face" src={avatarUrl} alt="" width={size} height={size} referrerPolicy="no-referrer" onError={() => setBroken(true)} style={{ width: size, height: size }} />
    : <span className="face" style={{ width: size, height: size, fontSize: size * 0.4, background: color }} aria-hidden="true">{initialsOf(name)}</span>
}

type Now = { users: Online[]; guests: number }
const NOW = 'bappi-online'
let latest: Now = { users: [], guests: 0 }

// Tells the site this person is here (every tab, every 25 seconds) and passes on who else is. Sits in the header, shows nothing.
export function Presence() {
  useEffect(() => {
    let guestId = ''
    try {
      guestId = localStorage.getItem('jb-guest') ?? ''
      if (!guestId) { guestId = crypto.randomUUID(); localStorage.setItem('jb-guest', guestId) }
    } catch { guestId = Math.random().toString(36).slice(2, 14) }
    const ping = () => {
      if (document.visibilityState === 'hidden') return
      fetch('/api/presence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guestId, page: window.location.pathname }) })
        .then(r => r.json()).then(d => { latest = { users: d.users ?? [], guests: d.guests ?? 0 }; window.dispatchEvent(new Event(NOW)) }).catch(() => {})
    }
    ping()
    const timer = window.setInterval(ping, 25000)
    document.addEventListener('visibilitychange', ping)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', ping) }
  }, [])
  return null
}

// "Online now" on the home page: faces, names and the page each one is on. Only for signed-in people
// (the server sends names to nobody else), so a visitor sees no section at all.
export default function OnlineNow() {
  const [{ users, guests }, setNow] = useState<Now>(latest)
  useEffect(() => {
    const on = () => setNow(latest)
    on()
    window.addEventListener(NOW, on)
    return () => window.removeEventListener(NOW, on)
  }, [])
  if (!users.length) return null
  return <section className="lp2-sec online" aria-labelledby="home-online">
    <div className="online-head"><h2 className="hv-title" id="home-online">Online now</h2><p>{users.length} {users.length === 1 ? 'member' : 'members'}{guests > 0 && ` and ${guests} ${guests === 1 ? 'guest' : 'guests'}`}</p></div>
    <ul className="online-list">{users.map(u => <li key={u.id}><span className="online-face"><Face name={u.name} avatarUrl={u.avatarUrl} size={42} color={COLORS[u.id % COLORS.length]} /></span><div><strong>{u.name}</strong><span>{pageName(u.page)}</span></div></li>)}</ul>
  </section>
}

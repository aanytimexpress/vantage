'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Home } from '@/components/icons/Home'
import { MessageCircle } from '@/components/icons/MessageCircle'
import { Tags } from '@/components/icons/Tags'
import { Layers } from '@/components/icons/Layers'
import { Clock3 } from '@/components/icons/Clock3'

// Only inside the installed app (PC/phone install and the Android APK; html.pwa is set before the first paint by the
// script in app/layout.tsx). The normal website never renders any of this. Gives the app its own feel: a bottom tab
// bar with the main parts, a short fade when the page changes, and pull-to-refresh on iPhone and in the BAPPI Android app (Chrome-installed apps have their own).
const TABS = [
  { href: '/', label: 'Home', Icon: Home, on: (p: string) => p === '/' },
  // a plain link (full page load) on purpose: no third-party script may come along into the chat (see AdSenseScript)
  { href: '/messages', label: 'ALPHA 12', Icon: MessageCircle, on: (p: string) => p.startsWith('/messages'), plain: true },
  { href: '/metadata', label: 'Metadata', Icon: Tags, on: (p: string) => p.startsWith('/metadata') || p.startsWith('/tools/adobe-stock-metadata') },
  { href: '/batch', label: 'Batch', Icon: Layers, on: (p: string) => p.startsWith('/batch') },
  { href: '/work-hours', label: 'Team hours', Icon: Clock3, on: (p: string) => p.startsWith('/work-hours') || p.startsWith('/my-hours') },
]
const HIDE = /^\/(login|reset|register)(\/|$)/

export default function AppShell() {
  const path = usePathname() ?? '/'
  const [app, setApp] = useState(false)
  const [unread, setUnread] = useState(0)
  const first = useRef(true)

  useEffect(() => { setApp(document.documentElement.classList.contains('pwa')) }, [])

  // unread ALPHA 12 messages: the chat popup already counts them and tells the page
  useEffect(() => {
    if (!app) return
    const on = (e: Event) => setUnread(Number((e as CustomEvent<number>).detail) || 0)
    window.addEventListener('alpha12:unread', on)
    return () => window.removeEventListener('alpha12:unread', on)
  }, [app])

  // a short fade of the page when it changes, like moving between screens in an app
  useEffect(() => {
    if (!app) return
    if (first.current) { first.current = false; return }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const main = document.querySelector('main')
    main?.animate?.([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' })
  }, [app, path])

  // iPhone/iPad home-screen apps have no pull-to-refresh of their own
  useEffect(() => {
    if (!app || !(/iPad|iPhone|iPod|BappiApp\//.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))) return
    if (path.startsWith('/messages')) return
    const dot = document.createElement('div')
    dot.className = 'app-ptr'
    document.body.appendChild(dot)
    let y0 = -1, dy = 0
    const start = (e: TouchEvent) => { y0 = window.scrollY <= 0 && e.touches.length === 1 ? e.touches[0].clientY : -1; dy = 0 }
    const move = (e: TouchEvent) => {
      if (y0 < 0) return
      dy = Math.max(0, e.touches[0].clientY - y0)
      if (window.scrollY > 0) { y0 = -1; dy = 0 }
      dot.style.transform = `translate(-50%, ${Math.min(dy, 110) - 50}px) rotate(${dy * 3}deg)`
      dot.classList.toggle('ready', dy > 90)
    }
    const end = () => {
      if (y0 >= 0 && dy > 90) { dot.classList.add('spin'); location.reload(); return }
      y0 = -1; dy = 0; dot.style.transform = ''; dot.classList.remove('ready')
    }
    window.addEventListener('touchstart', start, { passive: true })
    window.addEventListener('touchmove', move, { passive: true })
    window.addEventListener('touchend', end)
    return () => { window.removeEventListener('touchstart', start); window.removeEventListener('touchmove', move); window.removeEventListener('touchend', end); dot.remove() }
  }, [app, path])

  if (!app || HIDE.test(path)) return null
  return <nav className="app-tabs" aria-label="App">
    {TABS.map(({ href, label, Icon, on, plain }) => {
      const active = on(path)
      const inner = <><span className="app-tab-ic"><Icon size={22} aria-hidden="true" />{plain && unread > 0 && !active && <b>{unread > 99 ? '99+' : unread}</b>}</span><span className="app-tab-l">{label}</span></>
      return plain
        ? <a key={href} href={href} className={`app-tab${active ? ' on' : ''}`} aria-current={active ? 'page' : undefined}>{inner}</a>
        : <Link key={href} href={href} className={`app-tab${active ? ' on' : ''}`} aria-current={active ? 'page' : undefined}>{inner}</Link>
    })}
  </nav>
}

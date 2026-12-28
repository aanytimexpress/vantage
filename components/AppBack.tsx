'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ArrowLeft } from '@/components/icons/ArrowLeft'

// Installed app only (html.pwa): on pages that are not one of the bottom tabs, the top bar shows a back arrow and the
// page's name, like screens in a phone app. On the tab pages it shows nothing and the logo stays.
const ROOTS = ['/', '/messages', '/metadata', '/batch', '/work-hours']
const NAMES: Record<string, string> = { '/tools': 'All tools', '/file-review': 'File review', '/guides': 'Guides', '/scripts': 'Scripts', '/extensions': 'Extensions', '/about-me': 'About me', '/about': 'About', '/notifications': 'Notifications', '/profile': 'Profile', '/dashboard': 'Dashboard', '/my-hours': 'My hours', '/admin': 'Admin', '/contact': 'Contact', '/privacy': 'Privacy', '/terms': 'Terms', '/software-library': 'Software library' }

const hasH1 = () => typeof document !== 'undefined' && !!document.querySelector('main h1')

export default function AppBack() {
  const path = usePathname() ?? '/'
  const router = useRouter()
  const [app, setApp] = useState(false)
  const [title, setTitle] = useState('')
  useEffect(() => { setApp(document.documentElement.classList.contains('pwa')) }, [])
  useEffect(() => {
    if (!app) return
    const read = () => {
      const named = NAMES[path] ?? Object.entries(NAMES).find(([k]) => path.startsWith(`${k}/`))?.[1]
      const h1 = document.querySelector('main h1')?.textContent?.trim()
      const fromDoc = document.title.split(/ \| | – /)[0].trim()
      setTitle(h1 || named || fromDoc)
    }
    read()
    const t = setTimeout(read, 400)
    return () => clearTimeout(t)
  }, [app, path])
  const root = ROOTS.includes(path)
  // like a phone app: the page's own big title shows first, the small title in the bar appears once you scroll past it
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    if (!app || root) return
    const on = () => setScrolled(window.scrollY > 56)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [app, root, path])
  useEffect(() => { if (app) document.documentElement.classList.toggle('pwa-sub', !root) }, [app, root])
  if (!app || root) return null
  const back = () => { if (window.history.length > 1) router.back(); else router.push('/') }
  return <div className="app-back">
    <button onClick={back} aria-label="Back"><ArrowLeft size={22} /></button>
    <strong className={scrolled || !hasH1() ? 'on' : ''}>{title}</strong>
  </div>
}

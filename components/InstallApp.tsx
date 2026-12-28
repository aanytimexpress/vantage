'use client'

import { useEffect, useState } from 'react'
import { Download } from '@/components/icons/Download'
import { X } from '@/components/icons/X'
import AppDownloads from '@/components/AppDownloads'

// "App" in the header. Hidden inside the installed app. Also registers the site's one service worker (public/push-sw.js,
// the same file and scope ALPHA 12 notifications use) so the app has an offline screen.
// App opens a small menu with both apps, Desktop app and Mobile app (components/AppDownloads.tsx).

const standalone = () => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: minimal-ui)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true || document.referrer.startsWith('android-app://') || /BappiApp\//.test(navigator.userAgent))
// The installed app (PC, phone, Android APK) asks for one permission when it is first opened: location (owner's
// rule). The position itself is not used, kept or sent anywhere. Everything else (notifications, camera and microphone
// for ALPHA 12 calls, folders for Metadata, files) is asked only when that part is used. Asked once per device.
const LOC = 'bappi-app-location-asked'
function askLocationOnce() {
  try { if (localStorage.getItem(LOC)) return; localStorage.setItem(LOC, '1') } catch { return }
  if (!('geolocation' in navigator)) return
  const ask = () => navigator.geolocation.getCurrentPosition(() => {}, () => {}, { timeout: 20000, maximumAge: 3600_000 })
  setTimeout(() => {
    if (navigator.permissions?.query) void navigator.permissions.query({ name: 'geolocation' }).then(s => { if (s.state === 'prompt') ask() }).catch(ask)
    else ask()
  }, 1200)
}

export default function InstallApp() {
  const [mode, setMode] = useState<'' | 'on'>('')
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      const reg = () => { void navigator.serviceWorker.register('/push-sw.js', { scope: '/' }).catch(() => {}) }
      if (document.readyState === 'complete') setTimeout(reg, 1500); else window.addEventListener('load', () => setTimeout(reg, 1500), { once: true })
    }
    // Inside an app: no App button. The phone apps get the app look (html.pwa, set in app/layout.tsx); the desktop
    // app looks exactly like the website on a PC (owner's ask, 28 Dec 2026).
    if (standalone()) { if (document.documentElement.classList.contains('pwa')) askLocationOnce(); return }
    setMode('on')
  }, [])

  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [open])

  if (!mode) return null
  return <div className="app-inst">
    <button className="app-inst-btn" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label="Get the BAPPI app" title="Get the BAPPI app"><Download size={16} aria-hidden="true" /><span>App</span></button>
    {open && <div className="app-inst-pop wide" role="dialog" aria-label="Get the BAPPI app">
      <button className="app-inst-x" aria-label="Close" onClick={() => setOpen(false)}><X size={14} /></button>
      <strong>BAPPI অ্যাপ</strong>
      <AppDownloads compact onPick={() => setOpen(false)} />
    </div>}
  </div>
}

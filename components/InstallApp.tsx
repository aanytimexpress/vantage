'use client'

import { useEffect, useRef, useState } from 'react'
import { Download } from '@/components/icons/Download'
import { X } from '@/components/icons/X'

// "Install app" in the header. PC (Chrome/Edge) and Android Chrome: one click opens the browser's own install box,
// after which BAPPI opens in its own window with no address bar or tabs, from the desktop/Start menu or home screen.
// iPhone/iPad Safari has no install box, so the button shows the two Share-menu steps. Inside the installed app
// (or when already installed) the button is hidden. Also registers the site's one service worker (public/push-sw.js,
// the same file and scope ALPHA 12 notifications use) so the app has an offline screen.
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
const APK = '/download/bappi.apk', DONE = 'bappi-app-installed'

const standalone = () => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: minimal-ui)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true || document.referrer.startsWith('android-app://') || /BappiApp\//.test(navigator.userAgent))
const isIOS = () => typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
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
const isAndroid = () => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)

export default function InstallApp() {
  const ev = useRef<BIPEvent | null>(null)
  const [mode, setMode] = useState<'' | 'prompt' | 'ios' | 'android' | 'desktop'>('')
  const [open, setOpen] = useState(false)
  const [apk, setApk] = useState(false)

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      const reg = () => { void navigator.serviceWorker.register('/push-sw.js', { scope: '/' }).catch(() => {}) }
      if (document.readyState === 'complete') setTimeout(reg, 1500); else window.addEventListener('load', () => setTimeout(reg, 1500), { once: true })
    }
    if (standalone()) { document.documentElement.classList.add('pwa'); askLocationOnce(); return }
    const onPrompt = (e: Event) => { e.preventDefault(); ev.current = e as BIPEvent; try { localStorage.removeItem(DONE) } catch {} setMode('prompt') }
    // already installed on this device (the browser stops offering the box): no button, until it offers it again
    const installed = (() => { try { return localStorage.getItem(DONE) === '1' } catch { return false } })()
    const onInstalled = () => { try { localStorage.setItem(DONE, '1') } catch {} ev.current = null; setMode(''); setOpen(false) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    // shown at once, also before the browser offers its install box (Chrome waits until the visitor has used the page a little)
    if (installed) { /* wait for the browser's own offer */ }
    else if (isIOS()) setMode('ios')
    else if (isAndroid()) setMode(m => m || 'android')
    else if ('serviceWorker' in navigator) setMode(m => m || 'desktop')
    // the APK link is offered only when the file is on the site
    if (isAndroid()) void fetch(APK, { method: 'HEAD' }).then(r => setApk(r.ok)).catch(() => {})
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled) }
  }, [])

  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [open])

  if (!mode) return null
  const click = async () => {
    if (mode === 'prompt' && ev.current && !apk) {
      const e = ev.current
      await e.prompt()
      const { outcome } = await e.userChoice
      if (outcome === 'accepted') { try { localStorage.setItem(DONE, '1') } catch {} ev.current = null; setMode('') }
      return
    }
    setOpen(o => !o)
  }
  const installNow = async () => { const e = ev.current; if (!e) return; setOpen(false); await e.prompt(); if ((await e.userChoice).outcome === 'accepted') { try { localStorage.setItem(DONE, '1') } catch {} ev.current = null; setMode('') } }

  return <div className="app-inst">
    <button className="app-inst-btn" onClick={click} aria-expanded={open} aria-label="Install the BAPPI app" title="Install the BAPPI app"><Download size={16} aria-hidden="true" /><span>App</span></button>
    {open && <div className="app-inst-pop" role="dialog" aria-label="Install the BAPPI app">
      <button className="app-inst-x" aria-label="Close" onClick={() => setOpen(false)}><X size={14} /></button>
      <strong>BAPPI অ্যাপ ইনস্টল করুন</strong>
      {mode === 'ios'
        ? <ol><li>Safari-তে নিচের <b>Share</b> বাটনে চাপুন</li><li><b>Add to Home Screen</b> বেছে নিন, তারপর <b>Add</b></li></ol>
        : <>
          <span>নিজের উইন্ডোতে খুলবে, ব্রাউজারের ঠিকানা-বার ছাড়া। ডেস্কটপ বা হোম স্ক্রিন থেকে সরাসরি।</span>
          <div className="app-inst-btns">
            {ev.current && <button className="app-inst-go" onClick={installNow}>এখনই ইনস্টল</button>}
            {apk && <a className="app-inst-apk" href={APK} download>Android APK</a>}
          </div>
          {!ev.current && !apk && (mode === 'android'
            ? <span className="app-inst-hint">Chrome মেনু (⋮) থেকে <b>Add to Home screen</b> বা <b>Install app</b> বেছে নিন।</span>
            : <span className="app-inst-hint">Chrome বা Edge-এর ঠিকানা-বারের ডান পাশের <b>Install</b> আইকনে ক্লিক করুন, অথবা মেনু (⋮) থেকে <b>Install BAPPI</b> / <b>Apps → Install this site as an app</b>।</span>)}
        </>}
    </div>}
  </div>
}

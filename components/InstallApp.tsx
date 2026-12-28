'use client'

import { useEffect, useState } from 'react'
import { Download } from '@/components/icons/Download'
import { X } from '@/components/icons/X'

// "App" in the header. Hidden inside the installed app. Also registers the site's one service worker (public/push-sw.js,
// the same file and scope ALPHA 12 notifications use) so the app has an offline screen.
// Owner's ask (28 Dec 2026): the App button downloads the BAPPI app straight away: the Windows installer (.exe) on
// Windows, the Android app (APK) on every other device but iPhone/iPad (which can't install an APK and get the Add to Home Screen steps). The file name carries the version, so
// no browser or cache hands out an older APK; bump it together with versionCode in the Android project.
const APK = '/download/bappi-v2.apk'
// Windows gets the BAPPI desktop app installer instead (same rule: the version is in the file name).
const EXE = '/download/BAPPI-Setup-1.0.0.exe'
const isWindows = () => typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent)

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

export default function InstallApp() {
  const [mode, setMode] = useState<'' | 'ios' | 'apk' | 'exe'>('')
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      const reg = () => { void navigator.serviceWorker.register('/push-sw.js', { scope: '/' }).catch(() => {}) }
      if (document.readyState === 'complete') setTimeout(reg, 1500); else window.addEventListener('load', () => setTimeout(reg, 1500), { once: true })
    }
    if (standalone()) { document.documentElement.classList.add('pwa'); askLocationOnce(); return }
    setMode(isIOS() ? 'ios' : isWindows() ? 'exe' : 'apk')
  }, [])

  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [open])

  if (!mode) return null
  // Owner's ask (28 Dec 2026, evening): App opens a small menu with both apps, Desktop app and Mobile app;
  // the one for this device is marked and listed first.
  const desktop = <a key="d" className={`app-inst-opt${mode === 'exe' ? ' on' : ''}`} href={EXE} download="BAPPI-Setup.exe" onClick={() => setOpen(false)}>
    <b>Desktop app</b><span>Windows PC (.exe)</span>
  </a>
  const mobile = <div key="m" className={`app-inst-opt${mode !== 'exe' ? ' on' : ''}`}>
    <a href={APK} download="BAPPI.apk" onClick={() => setOpen(false)}><b>Mobile app</b><span>Android (APK)</span></a>
    {mode === 'ios' && <ol><li>iPhone/iPad: Safari-তে <b>Share</b> বাটনে চাপুন</li><li><b>Add to Home Screen</b> বেছে নিন, তারপর <b>Add</b></li></ol>}
  </div>
  return <div className="app-inst">
    <button className="app-inst-btn" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label="Get the BAPPI app" title="Get the BAPPI app"><Download size={16} aria-hidden="true" /><span>App</span></button>
    {open && <div className="app-inst-pop" role="dialog" aria-label="Get the BAPPI app">
      <button className="app-inst-x" aria-label="Close" onClick={() => setOpen(false)}><X size={14} /></button>
      <strong>BAPPI অ্যাপ</strong>
      {mode === 'exe' ? [desktop, mobile] : [mobile, desktop]}
    </div>}
  </div>
}

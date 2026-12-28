'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Bell } from '@/components/icons/Bell'
import { X } from '@/components/icons/X'

// Asks once whether this PC may show bappi.online notifications (new ALPHA 12 messages, site news), then the browser
// asks Allow. "Not now" waits 14 days; a browser "Block" is never asked again. Once allowed, the subscription is
// kept up to date on every visit (and moves to whoever signs in on this browser).
const DISMISS = 'push-ask-later', SAVED = 'push-saved'
const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export async function turnOnPush(): Promise<'on' | 'denied' | 'unsupported' | 'failed'> {
  if (!supported()) return 'unsupported'
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'failed'
  try { await subscribe(); return 'on' } catch { return 'failed' }
}

async function subscribe() {
  const reg = await navigator.serviceWorker.register('/push-sw.js', { scope: '/' })
  await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    const { key } = await fetch('/api/push').then(r => r.json()) as { key: string }
    const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw })
  }
  await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON() }) })
  localStorage.setItem(SAVED, String(Date.now()))
}

export default function PushPrompt() {
  const path = usePathname() ?? ''
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!supported()) return
    if (Notification.permission === 'granted') {
      // keep this browser's subscription saved (every few hours, so it follows whoever is signed in)
      const last = Number(localStorage.getItem(SAVED) ?? 0)
      if (Date.now() - last > 6 * 3600_000 || path.startsWith('/messages')) void subscribe().catch(() => {})
      return
    }
    if (Notification.permission === 'denied') return
    if (path.startsWith('/admin') || path.startsWith('/login') || path.startsWith('/register')) return
    // inside the installed app, the notification question comes only in ALPHA 12 (each permission is asked where it is used)
    if (window.matchMedia('(display-mode: standalone)').matches && !path.startsWith('/messages')) return
    const later = Number(localStorage.getItem(DISMISS) ?? 0)
    if (Date.now() - later < 14 * 24 * 3600_000) return
    const t = setTimeout(() => setShow(true), 7000)
    return () => clearTimeout(t)
  }, [path])
  if (!show) return null
  const notNow = () => { localStorage.setItem(DISMISS, String(Date.now())); setShow(false) }
  return <div className="push-ask" role="dialog" aria-label="Turn on notifications">
    <span className="push-ask-ic"><Bell size={20} /></span>
    <div className="push-ask-text">
      <strong>নোটিফিকেশন চালু করবেন?</strong>
      <span>কেউ ALPHA 12-এ মেসেজ দিলে বা সাইটে নতুন কিছু এলে আপনার পিসিতে জানিয়ে দেব, সাইট বন্ধ থাকলেও।</span>
      <div className="push-ask-btns">
        <button className="push-yes" disabled={busy} onClick={async () => { setBusy(true); const r = await turnOnPush(); if (r !== 'on') localStorage.setItem(DISMISS, String(Date.now())); setShow(false) }}>চালু করুন</button>
        <button className="push-no" onClick={notNow}>এখন না</button>
      </div>
    </div>
    <button className="push-x" aria-label="Close" onClick={notNow}><X size={14} /></button>
  </div>
}

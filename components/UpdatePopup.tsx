'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ANNOUNCE } from '@/lib/messages/notice'

// "What's new" popup, shown once to each signed-in user after an update. Change UPDATE.id for the next
// announcement and everyone sees it again. Closing it is remembered in this browser, per account.
const OLD_UPDATE = {
  id: '2026-12-23-file-review-open',
  title: 'নতুন ফিচার: File Review এখন সবার জন্য',
  intro: 'Adobe Stock-এ টেমপ্লেট জমা দেওয়ার আগে এখন নিজেই ফাইল চেক করে নিতে পারবেন।',
  points: [
    'টেমপ্লেটের ZIP বা ফোল্ডার দিন: মূল ফাইল (AIT বা INDT), Thumbnail.jpg আর Preview1.jpg।',
    'যেখানে ভুল আছে, ডিজাইনের ওপর নম্বর দেওয়া লাল দাগে দেখাবে, পাশে সাজানো তালিকায় কী ঠিক করতে হবে।',
    'ব্র্যান্ডের নাম ও লোগো, ফন্ট, সোয়াচ, DPI, বানান, আসল সাল আর লুকানো বা পেজের বাইরের ছবি, সব চেক হয়।',
    'InDesign ফাইলে পেজের ওপর লাল দাগ দেখতে INDT-এর পাশে একই নামে তার PDF export রাখুন।',
  ],
  link: { href: '/file-review', text: 'File Review খুলুন' },
  button: 'পরে দেখব',
}

// The Messages launch notice replaces it once approved, and shows to every visitor (signed in or not).
const UPDATE = ANNOUNCE.live
  ? { id: ANNOUNCE.id, title: ANNOUNCE.title, intro: ANNOUNCE.intro, points: ANNOUNCE.points, highlight: ANNOUNCE.highlight, link: { href: '/messages', text: ANNOUNCE.linkText }, button: 'পরে দেখব' }
  : OLD_UPDATE

export default function UpdatePopup() {
  const [key, setKey] = useState<string | null>(null)
  const path = usePathname() ?? ''

  useEffect(() => {
    let live = true
    fetch('/api/auth/me').then(r => r.json()).then(d => {
      const id = d?.user?.id ?? (ANNOUNCE.live ? 'guest' : null)
      if (!live || !id) return
      const k = `bappi-update-seen:${UPDATE.id}:${id}`
      let seen = false
      try { seen = localStorage.getItem(k) === '1' } catch { /* storage blocked: show it */ }
      if (!seen) setKey(k)
    }).catch(() => {})
    return () => { live = false }
  }, [])

  useEffect(() => {
    if (!key) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!key || path.startsWith('/messages')) return null
  function close() {
    try { localStorage.setItem(key!, '1') } catch { /* nothing to remember with */ }
    setKey(null)
  }

  return <div className="upd-back" onClick={close} role="presentation">
    <div className="upd-card" role="dialog" aria-modal="true" aria-labelledby="upd-title" lang="bn" onClick={e => e.stopPropagation()}>
      <button className="upd-x" onClick={close} aria-label="বন্ধ করুন">×</button>
      <div className="upd-badge"><img src="/logo.png" alt="" width={56} height={56} /><span>✨</span></div>
      <h2 id="upd-title">{UPDATE.title}</h2>
      <p className="upd-intro">{UPDATE.intro}</p>
      <ul>{UPDATE.points.map((p, i) => <li key={p} className={'highlight' in UPDATE && UPDATE.highlight === i ? 'upd-hi' : undefined}><i aria-hidden="true">{'highlight' in UPDATE && UPDATE.highlight === i ? '⚡' : '✓'}</i><span>{p}</span></li>)}</ul>
      {UPDATE.link && <a className="upd-ok" href={UPDATE.link.href} onClick={close} autoFocus>{UPDATE.link.text}</a>}
      <button className={UPDATE.link ? 'upd-later' : 'upd-ok'} onClick={close} autoFocus={!UPDATE.link}>{UPDATE.button}</button>
    </div>
  </div>
}

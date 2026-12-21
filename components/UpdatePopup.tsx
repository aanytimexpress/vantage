'use client'

import { useEffect, useState } from 'react'

// "What's new" popup, shown once to each signed-in user after an update. Change UPDATE.id for the next
// announcement and everyone sees it again. Closing it is remembered in this browser, per account.
const UPDATE = {
  id: '2026-12-21-metadata-tags',
  title: 'নতুন আপডেট: মেটাডেটা টুল ঠিক করা হয়েছে',
  intro: 'আপনাদের জানানো সমস্যাটি আমরা ঠিক করেছি। এখন থেকে:',
  points: [
    'JPG ফাইলে সর্বোচ্চ ৪০টি ট্যাগ বসবে। কোনো অ্যাপে আর ৮০টি ট্যাগ দেখাবে না।',
    'ফাইলে আগে থেকে কোনো ট্যাগ থাকলে, তা মুছে শুধু নতুন ট্যাগ বসবে।',
    'একবার ট্যাগ দেওয়া ফাইলে আবার ট্যাগ দিলে, আগের সব ট্যাগ মুছে নতুনগুলো বসবে।',
    'একই টেমপ্লেট বা ফোল্ডার আবার আপলোড করলে, প্রতিবার AI নতুন করে ট্যাগ তৈরি করবে। আগের ট্যাগ আর ব্যবহার হবে না।',
  ],
  button: 'ঠিক আছে, বুঝেছি',
}

export default function UpdatePopup() {
  const [key, setKey] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    fetch('/api/auth/me').then(r => r.json()).then(d => {
      const id = d?.user?.id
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

  if (!key) return null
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
      <ul>{UPDATE.points.map(p => <li key={p}><i aria-hidden="true">✓</i><span>{p}</span></li>)}</ul>
      <button className="upd-ok" onClick={close} autoFocus>{UPDATE.button}</button>
    </div>
  </div>
}

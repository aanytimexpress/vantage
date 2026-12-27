'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Eye } from '@/components/icons/Eye'
import { visitorId } from '@/lib/track'

type Stats = { total: number | null; online: number }
const EVENT = 'bappi-visits'

// Counts one visit per page view (in the layout, on every page) and shares the new totals with any counter
// on the page.
export function VisitBeacon() {
  const path = usePathname()
  useEffect(() => {
    if (!path || path.startsWith('/admin')) return
    fetch('/api/visits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path, visitorId: visitorId() }) }).then(r => r.json()).then((d: Stats) => window.dispatchEvent(new CustomEvent(EVENT, { detail: d }))).catch(() => {})
  }, [path])
  return null
}

// The public counter: total visits and people online now, refreshed every 10 seconds, counting up smoothly.
export default function VisitCounter() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [shown, setShown] = useState(0)
  const from = useRef(0)
  useEffect(() => {
    const take = (d: Stats) => { if (typeof d?.total === 'number') setStats(d) }
    const onEvent = (e: Event) => take((e as CustomEvent<Stats>).detail)
    const poll = () => { if (document.visibilityState !== 'hidden') fetch('/api/visits').then(r => r.json()).then(take).catch(() => {}) }
    window.addEventListener(EVENT, onEvent)
    poll()
    const timer = window.setInterval(poll, 30000)
    return () => { window.removeEventListener(EVENT, onEvent); window.clearInterval(timer) }
  }, [])
  useEffect(() => {
    if (stats?.total == null) return
    const start = from.current || Math.max(0, stats.total - 40), end = stats.total
    if (start === end) { setShown(end); return }
    const t0 = performance.now(), ms = from.current ? 600 : 1200
    let raf = 0
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms)
      setShown(Math.round(start + (end - start) * (1 - Math.pow(1 - k, 3))))
      if (k < 1) raf = requestAnimationFrame(step); else from.current = end
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [stats?.total])
  if (stats?.total == null) return null
  return <div className="visits" aria-live="polite">
    <span className="visits-total"><Eye size={15} aria-hidden="true" /><strong>{shown.toLocaleString('en-US')}</strong> total visits</span>
    <span className="visits-sep" aria-hidden="true" />
    <span className="visits-live"><i className="visits-dot" aria-hidden="true" /><strong>{Math.max(1, stats.online)}</strong> online now</span>
  </div>
}

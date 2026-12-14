'use client'

import { useEffect, useRef, useState } from 'react'

// Asks for fresh data every `ms` while the tab is visible, and once more when it becomes visible again.
export function usePoll<T>(url: string | null, ms = 10000) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [at, setAt] = useState<number | null>(null)
  const [live, setLive] = useState(true)
  const busy = useRef(false)
  useEffect(() => {
    if (!url) return
    let stop = false
    const load = async () => {
      if (busy.current || document.hidden) return
      busy.current = true
      try {
        const r = await fetch(url, { cache: 'no-store' })
        const d = await r.json().catch(() => ({}))
        if (stop) return
        if (!r.ok) setError(d.error ?? 'The numbers could not be loaded.')
        else { setData(d as T); setError(''); setAt(Date.now()) }
      } catch { if (!stop) setError('No connection. Trying again…') }
      finally { busy.current = false }
    }
    void load()
    const timer = setInterval(load, ms)
    const vis = () => { setLive(!document.hidden); if (!document.hidden) void load() }
    document.addEventListener('visibilitychange', vis)
    return () => { stop = true; clearInterval(timer); document.removeEventListener('visibilitychange', vis) }
  }, [url, ms])
  return { data, error, at, live }
}

// "12 s ago", re-rendered every second.
export function useAgo(at: number | null) {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(t) }, [])
  if (!at) return 'loading…'
  const s = Math.max(0, Math.round((Date.now() - at) / 1000))
  return s < 2 ? 'just now' : `${s}s ago`
}

export function ago(iso: string | null | undefined) {
  if (!iso) return '—'
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  const m = Math.round(s / 60); if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60); if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24); if (d < 31) return `${d} d ago`
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

// Downloads rows as a CSV file (opens fine in Excel).
export function downloadCsv(name: string, header: string[], rows: (string | number | null)[][]) {
  const cell = (v: string | number | null) => { const s = v === null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  const blob = new Blob(['﻿' + [header, ...rows].map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

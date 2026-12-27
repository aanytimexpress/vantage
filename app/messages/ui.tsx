'use client'
import { useEffect, useState } from 'react'
import { Users, X } from '@/components/icons/chat'

// ---------- times ----------
export const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const clockDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
const daysAgo = (iso: string, now: number) => Math.round((clockDay(new Date(now)) - clockDay(new Date(iso))) / 86_400_000)
const dateText = (iso: string, now: number) => { const d = new Date(iso); return d.toLocaleDateString([], { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}) }) }
// The whole date and time, for tooltips.
export const full = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })
// Short, for the chat list: now, 5m, 2h, Yesterday, Mon, 12 Dec.
export function short(iso: string, now = Date.now()) {
  const m = Math.floor((now - new Date(iso).getTime()) / 60_000), d = daysAgo(iso, now)
  if (m < 1) return 'now'
  if (m < 60) return `${m}m`
  if (d === 0 || m < 360) return `${Math.floor(m / 60)}h`
  if (d === 1) return 'Yesterday'
  if (d < 7) return new Date(iso).toLocaleDateString([], { weekday: 'short' })
  return dateText(iso, now)
}
// When someone was last on the site.
export function seenText(iso: string, now = Date.now()) {
  const m = Math.floor((now - new Date(iso).getTime()) / 60_000), d = daysAgo(iso, now)
  if (m < 2) return 'Active just now'
  if (m < 60) return `Active ${m} min ago`
  if (d === 0) { const h = Math.floor(m / 60), r = m % 60; return `Active ${h} h${h < 6 && r ? ` ${r} min` : ''} ago` }
  if (d === 1) return `Last seen yesterday, ${time(iso)}`
  if (d < 7) return `Last seen ${new Date(iso).toLocaleDateString([], { weekday: 'long' })}, ${time(iso)}`
  return `Last seen ${dateText(iso, now)}, ${time(iso)}`
}
export const dayTitle = (iso: string, now = Date.now()) => { const d = daysAgo(iso, now); return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : new Date(iso).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) }
// Re-renders every half minute, so "5 min ago" stays true.
export function useNow() { const [now, setNow] = useState(() => Date.now()); useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t) }, []); return now }

export const size = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || '?'

export function Avatar({ name, url, photo, group, small, online }: { name: string; url?: string | null; photo?: string; group?: boolean; small?: boolean; online?: boolean }) {
  const src = photo ?? url
  const av = <span className={`mx-av${group ? ' group' : ''}${small ? ' mx-av-xs' : ''}`} title={small ? name : undefined}>{src ? <img src={src} alt="" /> : group ? <Users size={18} /> : initials(name)}</span>
  return online ? <span className="mx-av-wrap">{av}<i className="mx-online" /></span> : av
}

export const sizeText = (n: number) => n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`

export function Modal({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: React.ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k) }, [onClose])
  return <div className="mx-modal" onClick={onClose}><div className={`mx-modal-card${wide ? ' wide' : ''}`} onClick={e => e.stopPropagation()}><header><h2>{title}</h2><button className="mx-icon" onClick={onClose}><X size={18} /></button></header>{children}</div></div>
}


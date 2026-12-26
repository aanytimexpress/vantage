'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Activity } from '@/components/icons/Activity'
import { Bell } from '@/components/icons/Bell'
import { Bot } from '@/components/icons/Bot'
import { CalendarClock } from '@/components/icons/CalendarClock'
import { ChevronRight } from '@/components/icons/ChevronRight'
import { Clock3 } from '@/components/icons/Clock3'
import { Crown } from '@/components/icons/Crown'
import { Database } from '@/components/icons/Database'
import { ExternalLink } from '@/components/icons/ExternalLink'
import { FileBarChart } from '@/components/icons/FileBarChart'
import { FileSearch } from '@/components/icons/FileSearch'
import { Globe } from '@/components/icons/Globe'
import { HardDriveDownload } from '@/components/icons/HardDriveDownload'
import { Hash } from '@/components/icons/Hash'
import { LayoutDashboard } from '@/components/icons/LayoutDashboard'
import { LayoutTemplate } from '@/components/icons/LayoutTemplate'
import { Layers } from '@/components/icons/Layers'
import { Menu } from '@/components/icons/Menu'
import { MessageCircle } from '@/components/icons/MessageCircle'
import { Package } from '@/components/icons/Package'
import { PanelLeftClose } from '@/components/icons/PanelLeftClose'
import { ShieldCheck } from '@/components/icons/ShieldCheck'
import { Users } from '@/components/icons/Users'
import { UsersRound } from '@/components/icons/UsersRound'
import { Wrench } from '@/components/icons/Wrench'
import { X } from '@/components/icons/X'
import './admin-shell.css'

type Me = { id: number; name: string; role: 'super_admin' | 'admin' | 'user'; avatarUrl?: string | null }
type Item = { href: string; label: string; icon: React.ReactNode; superOnly?: boolean; external?: boolean }
type Group = { title: string; items: Item[] }

// Every admin page in one place. Hash links (/admin#users) open a section of the main admin page.
const GROUPS: Group[] = [
  { title: 'Dashboard', items: [{ href: '/admin', label: 'Overview', icon: <LayoutDashboard size={16} /> }] },
  { title: 'People', items: [
    { href: '/admin#users', label: 'Accounts', icon: <Users size={16} /> },
    { href: '/admin#team', label: 'Team members', icon: <UsersRound size={16} /> },
    { href: '/admin#batch', label: 'Batch access', icon: <Layers size={16} /> },
  ] },
  { title: 'Tools', items: [
    { href: '/admin/tools', label: 'Tool manager', icon: <Wrench size={16} /> },
    { href: '/admin/ai', label: 'AI settings', icon: <Bot size={16} />, superOnly: true },
    { href: '/admin/software-library', label: 'Scripts & extensions', icon: <Package size={16} /> },
    { href: '/admin/studio', label: 'Template Studio', icon: <LayoutTemplate size={16} />, superOnly: true },
    { href: '/file-review', label: 'File review', icon: <FileSearch size={16} />, superOnly: true, external: true },
  ] },
  { title: 'Team hours', items: [
    { href: '/work-hours', label: 'Team hours', icon: <Clock3 size={16} />, external: true },
    { href: '/work-hours/reports', label: 'Monthly reports', icon: <FileBarChart size={16} />, external: true },
    { href: '/admin#channel', label: 'Discord connection', icon: <Hash size={16} /> },
    { href: '/admin#scans', label: 'Saved scans', icon: <CalendarClock size={16} /> },
  ] },
  { title: 'Site', items: [
    { href: '/admin/notifications', label: 'Notifications', icon: <Bell size={16} /> },
    { href: '/admin/messages', label: 'ALPHA 12', icon: <MessageCircle size={16} /> },
    { href: '/admin#site', label: 'Site content', icon: <Globe size={16} />, superOnly: true },
    { href: '/admin/reelfly', label: 'ReelFly Premium', icon: <Crown size={16} /> },
  ] },
  { title: 'System', items: [
    { href: '/admin#activity', label: 'Activity log', icon: <Activity size={16} /> },
    { href: '/admin/backup', label: 'Backup', icon: <HardDriveDownload size={16} />, superOnly: true },
    { href: '/admin#database', label: 'Database', icon: <Database size={16} />, superOnly: true },
  ] },
]

// The frame around every /admin page for admins: a sidebar with all sections, and the page beside it.
// Everyone else sees the page alone (each page shows its own "admins only" message).
export default function AdminShell({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? ''
  const [me, setMe] = useState<Me | null | undefined>(undefined)
  const [hash, setHash] = useState('')
  const [open, setOpen] = useState(false)
  const [slim, setSlim] = useState(false)

  useEffect(() => { fetch('/api/auth/me').then(r => r.json()).then(d => setMe(d.user ?? null)).catch(() => setMe(null)) }, [])
  useEffect(() => {
    const read = () => setHash(window.location.hash.slice(1))
    read(); window.addEventListener('hashchange', read)
    try { setSlim(localStorage.getItem('adm-slim') === '1') } catch {}
    return () => window.removeEventListener('hashchange', read)
  }, [])
  useEffect(() => { setOpen(false); setHash(window.location.hash.slice(1)) }, [path])
  const toggleSlim = () => setSlim(v => { try { localStorage.setItem('adm-slim', v ? '0' : '1') } catch {} return !v })

  if (!me || me.role === 'user') return <>{children}</>
  const isSuper = me.role === 'super_admin'
  const active = (href: string) => {
    const [p, h = ''] = href.split('#')
    if (p !== path) return false
    if (p === '/admin') return (h || 'overview') === (hash || 'overview')
    return true
  }
  const current = GROUPS.flatMap(g => g.items).find(i => active(i.href))

  return <div className={`ash${slim ? ' slim' : ''}${open ? ' open' : ''}`}>
    <aside className="ash-side" aria-label="Admin sections">
      <div className="ash-brand">
        <span className="ash-logo"><img src="/logo-112.webp" alt="" width={34} height={34} /></span>
        <div><strong>{isSuper ? 'Super admin' : 'Admin'}</strong><span>bappi.online control panel</span></div>
        <button className="ash-icon ash-close" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button>
      </div>
      <nav>{GROUPS.map(g => {
        const items = g.items.filter(i => !i.superOnly || isSuper)
        return items.length ? <div key={g.title} className="ash-group"><p>{g.title}</p>
          {items.map(i => {
            const on = active(i.href)
            const inner = <>{i.icon}<span>{i.label}</span>{i.external && <ExternalLink size={12} className="ash-ext" aria-hidden="true" />}</>
            // Hash links stay plain anchors, so the browser fires hashchange and the admin page switches section.
            return i.href.includes('#') || i.href === '/admin'
              ? <a key={i.href} href={i.href} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} title={i.label}>{inner}</a>
              : <Link key={i.href} href={i.href} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} title={i.label}>{inner}</Link>
          })}
        </div> : null
      })}</nav>
      <button className="ash-collapse" onClick={toggleSlim} title={slim ? 'Show labels' : 'Make the menu narrow'}><PanelLeftClose size={16} /><span>{slim ? 'Expand' : 'Collapse'}</span></button>
    </aside>
    {open && <button className="ash-scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
    <div className="ash-main">
      <div className="ash-bar">
        <button className="ash-icon ash-burger" onClick={() => setOpen(true)} aria-label="Open admin menu"><Menu size={18} /></button>
        <span className="ash-crumb">Admin<ChevronRight size={14} aria-hidden="true" /><b>{current?.label ?? 'Overview'}</b></span>
      </div>
      {children}
    </div>
  </div>
}

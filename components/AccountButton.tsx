'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Bell } from '@/components/icons/Bell'
import { LayoutGrid } from '@/components/icons/LayoutGrid'
import { LogOut } from '@/components/icons/LogOut'
import { Shield } from '@/components/icons/Shield'
import { UserRound } from '@/components/icons/UserRound'
import LiveUsers, { Face } from './LiveUsers'
import ThemeToggle from './ThemeToggle'

type Me = { id: number; name: string; email: string; role: 'super_admin' | 'admin' | 'user'; avatarUrl?: string | null }
export const roleLabel = { super_admin: 'Super admin', admin: 'Admin', user: 'Member' } as const

export default function AccountButton() {
  return <><LiveUsers /><ThemeToggle /><Account /></>
}

function Account() {
  const [me, setMe] = useState<Me | null | undefined>(undefined)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetch('/api/auth/me').then(r => r.json()).then(d => setMe(d.user ?? null)).catch(() => setMe(null))
  }, [])
  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false) }
    const esc = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  if (me === undefined) return <span className="acct-skel" aria-hidden="true" />
  if (!me) return <Link className="acct-login" href="/login"><UserRound size={15} aria-hidden="true" /> Sign in</Link>

  const logout = async () => { await fetch('/api/auth/logout', { method: 'POST' }); window.location.href = '/' }
  const admin = me.role === 'admin' || me.role === 'super_admin'

  return <div className="acct" ref={box}>
    <button className="acct-btn" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="menu" aria-label={`Account: ${me.name}`}>
      <Face name={me.name} avatarUrl={me.avatarUrl ?? null} size={34} />{admin && <Shield size={13} className="acct-shield" aria-hidden="true" />}
    </button>
    {open && <div className="acct-menu" role="menu">
      <div className="acct-who"><strong>{me.name}</strong><span>{me.email}</span><em className={`role-tag ${me.role}`}>{roleLabel[me.role]}</em></div>
      <Link role="menuitem" href="/dashboard" className="acct-item"><LayoutGrid size={15} aria-hidden="true" /> My dashboard</Link>
      {admin && <Link role="menuitem" href="/admin" className="acct-item"><Shield size={15} aria-hidden="true" /> {me.role === 'super_admin' ? 'Super admin dashboard' : 'Admin dashboard'}</Link>}
      <Link role="menuitem" href="/notifications" className="acct-item"><Bell size={15} aria-hidden="true" /> Notifications</Link>
      <button role="menuitem" className="acct-item" onClick={logout}><LogOut size={15} aria-hidden="true" /> Log out</button>
    </div>}
  </div>
}

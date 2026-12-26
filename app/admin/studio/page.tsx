'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowRight } from '@/components/icons/ArrowRight'
import { KeyRound } from '@/components/icons/KeyRound'
import { LayoutTemplate } from '@/components/icons/LayoutTemplate'
import { Loader2 } from 'lucide-react'
import { Lock } from '@/components/icons/Lock'
import { LockOpen } from '@/components/icons/LockOpen'
import '../../tools/tools.css'

// Super admin panel → Template Studio: the template factory, behind a PIN that only the super admin sets.
export default function StudioPage() {
  const [info, setInfo] = useState<{ pinSet: boolean; studio: string; unlocked?: boolean } | null | undefined>(undefined)
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [changing, setChanging] = useState(false)
  const [newPin, setNewPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => { fetch('/api/admin/studio').then(r => r.ok ? r.json() : null).then(setInfo).catch(() => setInfo(null)) }, [])

  const post = async (body: Record<string, string>) => {
    setBusy(true); setError(''); setMessage('')
    try {
      const r = await fetch('/api/admin/studio', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || 'Something went wrong.')
      return d as { studio?: string }
    } catch (e) { setError((e as Error).message); return null } finally { setBusy(false) }
  }
  const open = (studio?: string) => { window.location.assign(`${studio ?? info?.studio}/`) }

  if (info === undefined) return <main className="home"><div className="home-wrap"><p><Loader2 className="spin" size={18} /> Loading…</p></div></main>
  if (!info) return <main className="home"><div className="home-wrap"><div className="admin-gate"><h1>Super admin only</h1><p>Only the super admin can open the Template Studio.</p><Link className="btn primary" href="/">Home</Link></div></div></main>

  return <main className="home">
    <div className="home-wrap tool-page">
      <section className="head"><div><p className="crumb"><Link href="/admin">Admin panel</Link></p>
        <h1><LayoutTemplate size={26} aria-hidden="true" /> Template Studio</h1>
        <p>Generate designs, review them, then upload with one click. Locked with your PIN; after unlocking it stays open on this device for 12 hours.</p></div></section>
      {message && <div className="adm-done" role="status">{message}</div>}

      {info.unlocked && !changing ? (
        <div className="adm-box adm-form" style={{ maxWidth: 420 }}>
          <h2><LockOpen size={17} /> Studio is unlocked on this device</h2>
          <p style={{ margin: 0, color: 'var(--muted)' }}>Open it right away. Inside the Studio, the Admin button at the top brings you back here.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <a className="btn primary" href={`${info.studio}/`}>Open Studio <ArrowRight size={15} /></a>
            <button type="button" className="btn ghost" disabled={busy} onClick={async () => { if (await post({ action: 'lock' })) { setInfo({ ...info, unlocked: false }); setMessage('Studio locked on this device.') } }}>Lock now</button>
            <button type="button" className="btn ghost" onClick={() => { setChanging(true); setError(''); setPin('') }}>Change PIN</button>
          </div>
        </div>
      ) : !info.pinSet ? (
        <form className="adm-box adm-form" style={{ maxWidth: 420 }} onSubmit={async e => {
          e.preventDefault()
          if (pin !== pin2) { setError('The two PINs are not the same.'); return }
          const d = await post({ action: 'set', pin }); if (d) open(d.studio)
        }}>
          <h2><KeyRound size={17} /> Set your Studio PIN</h2>
          <label className="field"><span>New PIN (4 to 8 digits)</span><input type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} /></label>
          <label className="field"><span>Type it again</span><input type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={pin2} onChange={e => setPin2(e.target.value.replace(/\D/g, ''))} /></label>
          {error && <div className="alert" role="alert"><div><strong>That didn’t work</strong><p>{error}</p></div></div>}
          <button className="btn primary" disabled={busy || pin.length < 4}>{busy ? <Loader2 className="spin" size={15} /> : <Lock size={15} />} Save PIN and open</button>
        </form>
      ) : !changing ? (
        <form className="adm-box adm-form" style={{ maxWidth: 420 }} onSubmit={async e => { e.preventDefault(); const d = await post({ action: 'unlock', pin }); if (d) open(d.studio) }}>
          <h2><Lock size={17} /> Enter your PIN</h2>
          <label className="field"><span>PIN</span><input type="password" inputMode="numeric" autoComplete="current-password" autoFocus maxLength={8} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} /></label>
          {error && <div className="alert" role="alert"><div><strong>That didn’t work</strong><p>{error}</p></div></div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn primary" disabled={busy || pin.length < 4}>{busy ? <Loader2 className="spin" size={15} /> : <LockOpen size={15} />} Unlock Studio</button>
            <button type="button" className="btn ghost" onClick={() => { setChanging(true); setError(''); setPin('') }}>Change PIN</button>
          </div>
        </form>
      ) : (
        <form className="adm-box adm-form" style={{ maxWidth: 420 }} onSubmit={async e => { e.preventDefault(); if (await post({ action: 'change', pin, newPin })) { setChanging(false); setPin(''); setNewPin(''); setMessage('PIN changed.') } }}>
          <h2><KeyRound size={17} /> Change PIN</h2>
          <label className="field"><span>Current PIN</span><input type="password" inputMode="numeric" maxLength={8} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} /></label>
          <label className="field"><span>New PIN (4 to 8 digits)</span><input type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={newPin} onChange={e => setNewPin(e.target.value.replace(/\D/g, ''))} /></label>
          {error && <div className="alert" role="alert"><div><strong>That didn’t work</strong><p>{error}</p></div></div>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn primary" disabled={busy || pin.length < 4 || newPin.length < 4}>{busy ? <Loader2 className="spin" size={15} /> : <KeyRound size={15} />} Save new PIN</button>
            <button type="button" className="btn ghost" onClick={() => { setChanging(false); setError('') }}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  </main>
}

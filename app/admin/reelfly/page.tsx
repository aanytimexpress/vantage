'use client'
import Link from 'next/link'
import { ArrowLeft } from '@/components/icons/ArrowLeft'
import AccountButton from '@/components/AccountButton'
import ReelFlyManager from '@/components/ReelFlyManager'

// Super admin panel → ReelFly Premium: approve or reject payments and manage Premium users of the extension.
export default function AdminReelFlyPage() {
  return <main className="app">
    <header className="top">
      <Link href="/admin" className="brand admin-brand"><ArrowLeft size={16} aria-hidden="true" /><div><strong>Super admin panel</strong><span>Back to the admin panel</span></div></Link>
      <div className="top-right"><AccountButton /></div>
    </header>
    <div className="wrap">
      <section className="head"><div><h1>ReelFly Premium</h1><p>Approve Bangla QR payments, manage Premium users and their devices, and follow installs and free trials of the ReelFly extension.</p></div></section>
      <ReelFlyManager embedded />
    </div>
  </main>
}

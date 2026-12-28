'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Contrast } from '@/components/icons/Contrast'
import { Clock3 } from '@/components/icons/Clock3'
import { FileCode2 } from '@/components/icons/FileCode2'
import { FileSearch } from '@/components/icons/FileSearch'
import { Layers } from '@/components/icons/Layers'
import { LayoutGrid } from '@/components/icons/LayoutGrid'
import { Menu } from '@/components/icons/Menu'
import { Puzzle } from '@/components/icons/Puzzle'
import { Tags } from '@/components/icons/Tags'
import { UserRound } from '@/components/icons/UserRound'
import { X } from '@/components/icons/X'
import AccountButton from './AccountButton'
import NotificationBell from './Notifications'
import { Presence } from './LiveUsers'
import MessagesLink from './MessagesLink'
import InstallApp from './InstallApp'
import AppBack from './AppBack'
import ToolIcon from './ToolIcon'
import { useTools } from './useTools'

const BW = '/tools/black-and-white-converter'
const META = '/metadata'
const SCRIPTS = '/scripts'
const EXTENSIONS = '/extensions'
const label = (status: string) => status === 'coming_soon' ? 'Soon' : status === 'maintenance' ? 'Paused' : ''

// One header for the whole site. Menus are built from the tool registry.
export default function GlobalNav() {
  const data = useTools()
  const path = usePathname()
  const [drawer, setDrawer] = useState(false)
  // A details page says itself which of the two tabs it belongs to (nav-tab).
  const [libCat, setLibCat] = useState('')
  useEffect(() => { setLibCat(path === '/scripts' ? 'scripts' : path === '/extensions' ? 'extensions' : '') }, [path])
  useEffect(() => { const on = (e: Event) => setLibCat(String((e as CustomEvent).detail ?? '')); window.addEventListener('nav-tab', on); return () => window.removeEventListener('nav-tab', on) }, [])
  const scriptsOn = libCat === 'scripts', extensionsOn = libCat === 'extensions'

  useEffect(() => { setDrawer(false) }, [path])
  useEffect(() => {
    const esc = (event: KeyboardEvent) => { if (event.key === 'Escape') setDrawer(false) }
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('keydown', esc) }
  }, [])
  if (path?.startsWith('/login') || path?.startsWith('/reset')) return null

  const groups = (data?.categories ?? []).map(category => ({ category, tools: (data?.tools ?? []).filter(t => t.category === category.id) })).filter(g => g.tools.length)
  const item = (t: NonNullable<typeof data>['tools'][number]) => t.status === 'active'
    ? <Link key={t.id} href={t.route} className={`gnav-item${path === t.route ? ' on' : ''}`}><ToolIcon name={t.icon} /><span><strong>{t.name}</strong><em>{t.description}</em></span></Link>
    : <div key={t.id} className="gnav-item off" aria-disabled="true"><ToolIcon name={t.icon} /><span><strong>{t.name} <i>{label(t.status)}</i></strong><em>{t.description}</em></span></div>

  return <header className="gnav">
    <div className="gnav-in">
      <div className="gnav-left"><AppBack /><button className="gnav-burger" onClick={() => setDrawer(d => !d)} aria-label={drawer ? 'Close menu' : 'Open menu'} aria-expanded={drawer}>{drawer ? <X size={20} /> : <Menu size={20} />}</button>
      <Link href="/" className="gnav-brand"><img src="/logo-112.webp" alt="" width={34} height={34} /><span><strong>BAPPI</strong></span></Link></div>
      {/* Black & White (the image converter; every other tool is on the All tools page, linked in the footer), Metadata (the Adobe Stock generator), Batch (Template CSV, approved accounts only), Scripts and Extensions (two lists of the same library), and Team hours (signed-in members only). */}
      <nav className="gnav-links" aria-label="Main">
        <Link href={BW} className={`gnav-all${path?.startsWith(BW) ? ' on' : ''}`}>Black &amp; White</Link>
        <Link href={META} className={`gnav-all${path?.startsWith(META) ? ' on' : ''}`}>Metadata</Link>
        <Link href="/batch" className={`gnav-all${path?.startsWith('/batch') ? ' on' : ''}`}>Batch</Link>
        <Link href="/file-review" className={`gnav-all${path?.startsWith('/file-review') ? ' on' : ''}`}>File review</Link>
        {/* Plain links, so each list starts fresh when you switch between them. */}
        <a href={SCRIPTS} className={`gnav-all${scriptsOn ? ' on' : ''}`}>Scripts</a>
        <a href={EXTENSIONS} className={`gnav-all${extensionsOn ? ' on' : ''}`}>Extensions</a>
        {data?.signedIn && <Link href="/work-hours" className={`gnav-all${path?.startsWith('/work-hours') ? ' on' : ''}`}>Team hours</Link>}
        <Link href="/about-me" className={`gnav-all${path === '/about-me' ? ' on' : ''}`}>About me</Link>
      </nav>
      <div className="gnav-right"><InstallApp /><Presence /><MessagesLink active={!!path?.startsWith('/messages')} signedIn={!!data?.signedIn} /><NotificationBell /><AccountButton /></div>
    </div>
    {drawer && <div className="gnav-drawer">
      <Link href="/tools" className="gnav-all"><LayoutGrid size={15} aria-hidden="true" /> All tools</Link>
      <Link href={BW} className="gnav-all"><Contrast size={15} aria-hidden="true" /> Black &amp; White</Link>
      <Link href={META} className="gnav-all"><Tags size={15} aria-hidden="true" /> Metadata</Link>
      <Link href="/batch" className="gnav-all"><Layers size={15} aria-hidden="true" /> Batch</Link>
      <Link href="/file-review" className="gnav-all"><FileSearch size={15} aria-hidden="true" /> File review</Link>
      <a href={SCRIPTS} className="gnav-all"><FileCode2 size={15} aria-hidden="true" /> Scripts</a>
      <a href={EXTENSIONS} className="gnav-all"><Puzzle size={15} aria-hidden="true" /> Extensions</a>
      {data?.signedIn && <Link href="/work-hours" className="gnav-all"><Clock3 size={15} aria-hidden="true" /> Team hours</Link>}
      <Link href="/about-me" className="gnav-all"><UserRound size={15} aria-hidden="true" /> About me</Link>
      {groups.map(({ category, tools }) => <section key={category.id}><h3>{category.name}</h3>{tools.map(item)}</section>)}
    </div>}
  </header>
}

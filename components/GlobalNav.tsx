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
import { MessageCircle } from '@/components/icons/MessageCircle'
import { Puzzle } from '@/components/icons/Puzzle'
import { Tags } from '@/components/icons/Tags'
import { X } from '@/components/icons/X'
import AccountButton from './AccountButton'
import NotificationBell from './Notifications'
import MessagesLink from './MessagesLink'
import ToolIcon from './ToolIcon'
import { useTools } from './useTools'

const BW = '/tools/black-and-white-converter'
const META = '/metadata'
const SCRIPTS = '/software-library?cat=scripts'
const EXTENSIONS = '/software-library?cat=extensions'
const label = (status: string) => status === 'coming_soon' ? 'Soon' : status === 'maintenance' ? 'Paused' : ''

// One header for the whole site. Menus are built from the tool registry.
// With the chat popup on the page, the ALPHA 12 link opens it full screen right away (no new page to load).
const openAlpha = (e: React.MouseEvent) => {
  if ((window as unknown as { __alpha12Dock?: boolean }).__alpha12Dock && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); window.dispatchEvent(new Event('alpha12:open')) }
}

export default function GlobalNav() {
  const data = useTools()
  const path = usePathname()
  const [drawer, setDrawer] = useState(false)
  // usePathname has no query string, so the Scripts tab reads it from the address bar after each page load.
  const [libCat, setLibCat] = useState('')
  useEffect(() => { setLibCat(path === '/software-library' ? new URLSearchParams(window.location.search).get('cat') ?? '' : '') }, [path])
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
      <button className="gnav-burger" onClick={() => setDrawer(d => !d)} aria-label={drawer ? 'Close menu' : 'Open menu'} aria-expanded={drawer}>{drawer ? <X size={20} /> : <Menu size={20} />}</button>
      <Link href="/" className="gnav-brand"><img src="/logo-112.webp" alt="" width={34} height={34} /><span><strong>BAPPI</strong></span></Link>
      {/* Black & White (the image converter; every other tool is on the All tools page, linked in the footer), Metadata (the Adobe Stock generator), Batch (Template CSV, approved accounts only), Scripts and Extensions (two lists of the same library), and Team hours (signed-in members only). */}
      <nav className="gnav-links" aria-label="Main">
        {/* ALPHA 12, the encrypted messenger, for everyone (a visitor who isn't signed in is sent to sign in first).
            A plain link (full page load) on purpose: see components/AdSenseScript.tsx. */}
        <a href="/messages" onClick={openAlpha} className={`gnav-all gnav-alpha${path?.startsWith('/messages') ? ' on' : ''}`}><MessageCircle size={15} aria-hidden="true" /> ALPHA 12<i className="gnav-new">NEW</i></a>
        <Link href={BW} className={`gnav-all${path?.startsWith(BW) ? ' on' : ''}`}>Black &amp; White</Link>
        <Link href={META} className={`gnav-all${path?.startsWith(META) ? ' on' : ''}`}>Metadata</Link>
        <Link href="/batch" className={`gnav-all${path?.startsWith('/batch') ? ' on' : ''}`}>Batch</Link>
        <Link href="/file-review" className={`gnav-all${path?.startsWith('/file-review') ? ' on' : ''}`}>File review</Link>
        {/* Plain links: the library reads its filter from the address when it loads, so switching between
            Scripts and Extensions must load the page again. */}
        <a href={SCRIPTS} className={`gnav-all${scriptsOn ? ' on' : ''}`}>Scripts</a>
        <a href={EXTENSIONS} className={`gnav-all${extensionsOn ? ' on' : ''}`}>Extensions</a>
        {data?.signedIn && <Link href="/work-hours" className={`gnav-all${path?.startsWith('/work-hours') ? ' on' : ''}`}>Team hours</Link>}
      </nav>
      <div className="gnav-right">{data?.signedIn && <MessagesLink active={!!path?.startsWith('/messages')} />}<NotificationBell /><AccountButton /></div>
    </div>
    {drawer && <div className="gnav-drawer">
      <a href="/messages" onClick={e => { setDrawer(false); openAlpha(e) }} className="gnav-all gnav-alpha"><MessageCircle size={15} aria-hidden="true" /> ALPHA 12<i className="gnav-new">NEW</i></a>
      <Link href="/tools" className="gnav-all"><LayoutGrid size={15} aria-hidden="true" /> All tools</Link>
      <Link href={BW} className="gnav-all"><Contrast size={15} aria-hidden="true" /> Black &amp; White</Link>
      <Link href={META} className="gnav-all"><Tags size={15} aria-hidden="true" /> Metadata</Link>
      <Link href="/batch" className="gnav-all"><Layers size={15} aria-hidden="true" /> Batch</Link>
      <Link href="/file-review" className="gnav-all"><FileSearch size={15} aria-hidden="true" /> File review</Link>
      <a href={SCRIPTS} className="gnav-all"><FileCode2 size={15} aria-hidden="true" /> Scripts</a>
      <a href={EXTENSIONS} className="gnav-all"><Puzzle size={15} aria-hidden="true" /> Extensions</a>
      {data?.signedIn && <Link href="/work-hours" className="gnav-all"><Clock3 size={15} aria-hidden="true" /> Team hours</Link>}
      {groups.map(({ category, tools }) => <section key={category.id}><h3>{category.name}</h3>{tools.map(item)}</section>)}
    </div>}
  </header>
}

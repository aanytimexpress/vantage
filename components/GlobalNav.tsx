'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Clock3, FileCode2, Images, Layers, LayoutGrid, Menu, Package, Puzzle, Search, Tags, X } from 'lucide-react'
import AccountButton from './AccountButton'
import NotificationBell from './Notifications'
import ToolIcon from './ToolIcon'
import { useTools } from './useTools'

const META = '/tools/adobe-stock-metadata-generator'
const SCRIPTS = '/software-library?cat=scripts'
const EXTENSIONS = '/software-library?cat=extensions'
const label = (status: string) => status === 'coming_soon' ? 'Soon' : status === 'maintenance' ? 'Paused' : ''

// One header for the whole site. Menus are built from the tool registry.
export default function GlobalNav() {
  const data = useTools()
  const path = usePathname()
  const [open, setOpen] = useState('')
  const [drawer, setDrawer] = useState(false)
  // usePathname has no query string, so the Scripts tab reads it from the address bar after each page load.
  const [libCat, setLibCat] = useState('')
  useEffect(() => { setLibCat(path === '/software-library' ? new URLSearchParams(window.location.search).get('cat') ?? '' : '') }, [path])
  useEffect(() => { const on = (e: Event) => setLibCat(String((e as CustomEvent).detail ?? '')); window.addEventListener('nav-tab', on); return () => window.removeEventListener('nav-tab', on) }, [])
  const scriptsOn = libCat === 'scripts', extensionsOn = libCat === 'extensions'
  const bar = useRef<HTMLElement>(null)

  useEffect(() => { setOpen(''); setDrawer(false) }, [path])
  useEffect(() => {
    const close = (event: MouseEvent) => { if (!bar.current?.contains(event.target as Node)) setOpen('') }
    const esc = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(''); setDrawer(false) } }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [])
  if (path?.startsWith('/login') || path?.startsWith('/reset')) return null

  const groups = (data?.categories ?? []).map(category => ({ category, tools: (data?.tools ?? []).filter(t => t.category === category.id) })).filter(g => g.tools.length)
  const item = (t: NonNullable<typeof data>['tools'][number]) => t.status === 'active'
    ? <Link key={t.id} href={t.route} className={`gnav-item${path === t.route ? ' on' : ''}`}><ToolIcon name={t.icon} /><span><strong>{t.name}</strong><em>{t.description}</em></span></Link>
    : <div key={t.id} className="gnav-item off" aria-disabled="true"><ToolIcon name={t.icon} /><span><strong>{t.name} <i>{label(t.status)}</i></strong><em>{t.description}</em></span></div>

  return <header className="gnav" ref={bar}>
    <div className="gnav-in">
      <button className="gnav-burger" onClick={() => setDrawer(d => !d)} aria-label={drawer ? 'Close menu' : 'Open menu'} aria-expanded={drawer}>{drawer ? <X size={20} /> : <Menu size={20} />}</button>
      <Link href="/" className="gnav-brand"><img src="/logo.svg" alt="" /><span><strong>BAPPI</strong></span></Link>
      {/* Five items: one Tools menu (every category in columns), Metadata (the Adobe Stock generator), Batch (Template CSV, approved accounts only), Scripts (the Scripts category of the Software Library), Software, Team hours and Portfolio. */}
      <nav className="gnav-links" aria-label="Main">
        <div className="gnav-group">
          <button className={open === 'tools' || (path?.startsWith('/tools') && !path.startsWith(META)) ? 'on' : ''} onClick={() => setOpen(o => o === 'tools' ? '' : 'tools')} aria-expanded={open === 'tools'}>Tools<ChevronDown size={14} aria-hidden="true" /></button>
          {open === 'tools' && <div className="gnav-menu gnav-mega">
            {groups.map(({ category, tools }) => <section key={category.id}><h4>{category.name}</h4>{tools.map(item)}</section>)}
            <Link href="/tools" className="gnav-mega-all"><LayoutGrid size={15} aria-hidden="true" /> All tools</Link>
          </div>}
        </div>
        <Link href={META} className={`gnav-all${path?.startsWith(META) ? ' on' : ''}`}>Metadata</Link>
        <Link href="/batch" className={`gnav-all${path?.startsWith('/batch') ? ' on' : ''}`}>Batch</Link>
        {/* Plain links: the library reads its filter from the address when it loads, so switching between
            Scripts and Software must load the page again. */}
        <a href={SCRIPTS} className={`gnav-all${scriptsOn ? ' on' : ''}`}>Scripts</a>
        <a href="/software-library" className={`gnav-all${path?.startsWith('/software-library') && !scriptsOn && !extensionsOn ? ' on' : ''}`}>Software</a>
        <a href={EXTENSIONS} className={`gnav-all${extensionsOn ? ' on' : ''}`}>Extensions</a>
        <Link href="/work-hours" className={`gnav-all${path?.startsWith('/work-hours') ? ' on' : ''}`}>Team hours</Link>
        <Link href="/portfolio" className={`gnav-all${path?.startsWith('/portfolio') ? ' on' : ''}`}>Portfolio</Link>
      </nav>
      <div className="gnav-right"><button className="gnav-search" onClick={() => window.dispatchEvent(new Event('open-palette'))} aria-label="Search tools (Ctrl+K)"><Search size={15} aria-hidden="true" /><span>Search</span><kbd>Ctrl K</kbd></button><NotificationBell /><AccountButton /></div>
    </div>
    {drawer && <div className="gnav-drawer">
      <Link href="/tools" className="gnav-all"><LayoutGrid size={15} aria-hidden="true" /> All tools</Link>
      <Link href={META} className="gnav-all"><Tags size={15} aria-hidden="true" /> Metadata</Link>
      <Link href="/batch" className="gnav-all"><Layers size={15} aria-hidden="true" /> Batch</Link>
      <a href={SCRIPTS} className="gnav-all"><FileCode2 size={15} aria-hidden="true" /> Scripts</a>
      <Link href="/software-library" className="gnav-all"><Package size={15} aria-hidden="true" /> Software Library</Link>
      <a href={EXTENSIONS} className="gnav-all"><Puzzle size={15} aria-hidden="true" /> Extensions</a>
      <Link href="/work-hours" className="gnav-all"><Clock3 size={15} aria-hidden="true" /> Team hours</Link>
      <Link href="/portfolio" className="gnav-all"><Images size={15} aria-hidden="true" /> Portfolio</Link>
      {groups.map(({ category, tools }) => <section key={category.id}><h3>{category.name}</h3>{tools.map(item)}</section>)}
    </div>}
  </header>
}

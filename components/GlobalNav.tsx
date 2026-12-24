'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { BadgeCheck, ChevronDown, Clock3, FileCode2, FileSearch, Images, Layers, LayoutGrid, Menu, Package, Puzzle, Tags, X } from 'lucide-react'
import AccountButton from './AccountButton'
import NotificationBell from './Notifications'
import ToolIcon from './ToolIcon'
import { useTools } from './useTools'

const META = '/metadata'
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

  const finder = data?.tools.some(t => t.id === 'approved-finder')
  const groups = (data?.categories ?? []).map(category => ({ category, tools: (data?.tools ?? []).filter(t => t.category === category.id) })).filter(g => g.tools.length)
  // Tools menu: stock tools as the big cards on the left, designer tools in tidy columns, team tools (signed-in
  // members only) as a small strip at the bottom.
  const ORDER = ['image', 'design', 'file', 'productivity', 'utilities']
  const stock = groups.find(g => g.category.id === 'stock')?.tools ?? []
  const designer = groups.filter(g => ORDER.includes(g.category.id)).sort((a, b) => ORDER.indexOf(a.category.id) - ORDER.indexOf(b.category.id))
  const team = groups.find(g => g.category.id === 'work')?.tools ?? []
  const megaItem = (t: NonNullable<typeof data>['tools'][number]) => t.status === 'active'
    ? <Link key={t.id} href={t.route} className={`gm-item${path === t.route ? ' on' : ''}`} data-cat={t.category}><span className="gm-ic"><ToolIcon name={t.icon} size={17} /></span><span><strong>{t.name}</strong><em>{t.description}</em></span></Link>
    : <div key={t.id} className="gm-item off" data-cat={t.category} aria-disabled="true"><span className="gm-ic"><ToolIcon name={t.icon} size={17} /></span><span><strong>{t.name} <i>{label(t.status)}</i></strong><em>{t.description}</em></span></div>
  const item = (t: NonNullable<typeof data>['tools'][number]) => t.status === 'active'
    ? <Link key={t.id} href={t.route} className={`gnav-item${path === t.route ? ' on' : ''}`}><ToolIcon name={t.icon} /><span><strong>{t.name}</strong><em>{t.description}</em></span></Link>
    : <div key={t.id} className="gnav-item off" aria-disabled="true"><ToolIcon name={t.icon} /><span><strong>{t.name} <i>{label(t.status)}</i></strong><em>{t.description}</em></span></div>

  return <header className="gnav" ref={bar}>
    <div className="gnav-in">
      <button className="gnav-burger" onClick={() => setDrawer(d => !d)} aria-label={drawer ? 'Close menu' : 'Open menu'} aria-expanded={drawer}>{drawer ? <X size={20} /> : <Menu size={20} />}</button>
      <Link href="/" className="gnav-brand"><img src="/logo.png" alt="" width={34} height={34} /><span><strong>BAPPI</strong></span></Link>
      {/* Five items: one Tools menu (every category in columns), Metadata (the Adobe Stock generator), Batch (Template CSV, approved accounts only), Scripts (the Scripts category of the Software Library), Software, Team hours (signed-in members only) and Portfolio. */}
      <nav className="gnav-links" aria-label="Main">
        <div className="gnav-group">
          <button className={open === 'tools' || (path?.startsWith('/tools') && !path.startsWith(META)) ? 'on' : ''} onClick={() => setOpen(o => o === 'tools' ? '' : 'tools')} aria-expanded={open === 'tools'}>Tools<ChevronDown size={14} aria-hidden="true" /></button>
          {open === 'tools' && <div className="gnav-menu gm">
            {!!stock.length && <aside className="gm-feature">
              <h4>For stock contributors</h4>
              {stock.map(t => t.status === 'active'
                ? <Link key={t.id} href={t.route} className="gm-card"><span className="gm-ic"><ToolIcon name={t.icon} size={19} /></span><strong>{t.name}</strong><em>{t.description}</em></Link>
                : <div key={t.id} className="gm-card off"><span className="gm-ic"><ToolIcon name={t.icon} size={19} /></span><strong>{t.name} <i>{label(t.status)}</i></strong><em>{t.description}</em></div>)}
            </aside>}
            <div className="gm-cols">{designer.map(({ category, tools }) => <section key={category.id}><h4>{category.name}</h4>{tools.map(megaItem)}</section>)}</div>
            <div className="gm-foot">
              <Link href="/tools" className="gm-all"><LayoutGrid size={15} aria-hidden="true" /> See all tools</Link>
              {!!team.length && <div className="gm-team"><span>Team</span>{team.filter(t => t.status === 'active').map(t => <Link key={t.id} href={t.route}><ToolIcon name={t.icon} size={13} />{t.name}</Link>)}</div>}
            </div>
          </div>}
        </div>
        <Link href={META} className={`gnav-all${path?.startsWith(META) ? ' on' : ''}`}>Metadata</Link>
        <Link href="/batch" className={`gnav-all${path?.startsWith('/batch') ? ' on' : ''}`}>Batch</Link>
        {finder && <Link href="/approved" className={`gnav-all gnav-wide${path?.startsWith('/approved') ? ' on' : ''}`}>Approved</Link>}
        <Link href="/file-review" className={`gnav-all${path?.startsWith('/file-review') ? ' on' : ''}`}>File review</Link>
        {/* Plain links: the library reads its filter from the address when it loads, so switching between
            Scripts and Software must load the page again. */}
        <a href={SCRIPTS} className={`gnav-all${scriptsOn ? ' on' : ''}`}>Scripts</a>
        <a href="/software-library" className={`gnav-all${path?.startsWith('/software-library') && !scriptsOn && !extensionsOn ? ' on' : ''}`}>Software</a>
        <a href={EXTENSIONS} className={`gnav-all${extensionsOn ? ' on' : ''}`}>Extensions</a>
        {data?.signedIn && <Link href="/work-hours" className={`gnav-all${path?.startsWith('/work-hours') ? ' on' : ''}`}>Team hours</Link>}
        <Link href="/portfolio" className={`gnav-all${path?.startsWith('/portfolio') ? ' on' : ''}`}>Portfolio</Link>
      </nav>
      <div className="gnav-right"><NotificationBell /><AccountButton /></div>
    </div>
    {drawer && <div className="gnav-drawer">
      <Link href="/tools" className="gnav-all"><LayoutGrid size={15} aria-hidden="true" /> All tools</Link>
      <Link href={META} className="gnav-all"><Tags size={15} aria-hidden="true" /> Metadata</Link>
      <Link href="/batch" className="gnav-all"><Layers size={15} aria-hidden="true" /> Batch</Link>
      {finder && <Link href="/approved" className="gnav-all"><BadgeCheck size={15} aria-hidden="true" /> Approved Finder</Link>}
      <Link href="/file-review" className="gnav-all"><FileSearch size={15} aria-hidden="true" /> File review</Link>
      <a href={SCRIPTS} className="gnav-all"><FileCode2 size={15} aria-hidden="true" /> Scripts</a>
      <Link href="/software-library" className="gnav-all"><Package size={15} aria-hidden="true" /> Software Library</Link>
      <a href={EXTENSIONS} className="gnav-all"><Puzzle size={15} aria-hidden="true" /> Extensions</a>
      {data?.signedIn && <Link href="/work-hours" className="gnav-all"><Clock3 size={15} aria-hidden="true" /> Team hours</Link>}
      <Link href="/portfolio" className="gnav-all"><Images size={15} aria-hidden="true" /> Portfolio</Link>
      {groups.map(({ category, tools }) => <section key={category.id}><h3>{category.name}</h3>{tools.map(item)}</section>)}
    </div>}
  </header>
}

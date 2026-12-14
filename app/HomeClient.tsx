'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowRight, Bell, BookOpen, Command, LayoutGrid, Search, Sparkles, Wand2, X, Zap } from 'lucide-react'
import { SoftwareCard, type Card } from '@/components/SoftwareBits'
import '@/app/software-library/software.css'
import ToolIcon from '@/components/ToolIcon'
import { useTools, type ToolsData } from '@/components/useTools'
import VisitCounter from '@/components/VisitCounter'
import NewYearGreeting, { NewYearPill } from '@/components/NewYear'
import type { HomeNews, HomeStats } from '@/lib/home-stats'
import './home.css'

export type HomeSite = { developer: { show: boolean; name: string; role: string; bio: string; photoUrl: string; facebook?: string; youtube?: string }; footerText: string; announcement: { show: boolean; text: string } }
export type { HomeNews, HomeStats }

// Brand marks drawn inline (the icon library has no brand logos).
const FacebookIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.69.24 2.69.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z"/></svg>
const YoutubeIcon = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>

export type HomeSoftware = { items: Card[]; total: number }

const fmt = (n: number | null | undefined) => typeof n === 'number' ? new Intl.NumberFormat('en').format(n) : '—'
const dateText = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka' }).format(new Date(iso))

// Rendered on the server with the tools, site text, software, numbers and news already filled in (app/page.tsx),
// then refreshed in the browser.
export default function Home({ initialTools, initialSite, initialSoftware, initialStats, news = [], guideCount = 0, children }: { initialTools?: ToolsData | null; initialSite?: HomeSite | null; initialSoftware?: HomeSoftware | null; initialStats?: HomeStats | null; news?: HomeNews[]; guideCount?: number; children?: React.ReactNode }) {
  const data = useTools(initialTools)
  const [site, setSite] = useState<HomeSite | null>(initialSite ?? null)
  const [hidden, setHidden] = useState(true)
  const [software, setSoftware] = useState<HomeSoftware | null>(initialSoftware ?? null)
  const [stats, setStats] = useState<HomeStats | null>(initialStats ?? null)
  useEffect(() => {
    fetch('/api/site').then(r => r.json()).then(d => {
      setSite(d.site)
      try { setHidden(localStorage.getItem('jb-announce') === d.site?.announcement?.text) } catch { setHidden(false) }
    }).catch(() => {})
    fetch('/api/software?sort=updated').then(r => r.json()).then(d => setSoftware({ items: [...(d.featured ?? []), ...(d.items ?? [])].filter((x: Card, i: number, a: Card[]) => a.findIndex(y => y.id === x.id) === i).slice(0, 4), total: d.total ?? 0 })).catch(() => {})
    // The numbers strip refreshes every 30 seconds while the page is in view.
    const poll = () => { if (document.visibilityState !== 'hidden') fetch('/api/stats').then(r => r.ok ? r.json() : null).then(d => { if (d && 'templates' in d) setStats(d) }).catch(() => {}) }
    const timer = window.setInterval(poll, 30000)
    return () => window.clearInterval(timer)
  }, [])

  // A closed announcement stays closed until the admin writes a new one.
  const dismiss = () => { setHidden(true); try { localStorage.setItem('jb-announce', site?.announcement.text ?? '') } catch {} }
  const openSearch = () => window.dispatchEvent(new Event('open-palette'))

  const tools = data?.tools ?? []
  // Designer tools first (in category order), team tools in their own row at the end. The Adobe Stock tool,
  // the most used one, is the wide featured card.
  const ORDER = ['stock', 'image', 'design', 'file', 'productivity', 'utilities']
  const catName = (id: string) => (data?.categories ?? []).find(c => c.id === id)?.name ?? ''
  const designer = tools.filter(t => t.category !== 'work').sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category))
  const featured = designer.find(t => t.id === 'adobe-stock-metadata-generator' && t.status === 'active')
  const rest = designer.filter(t => t !== featured)
  // Two tools sit beside the featured card; the rest are listed by category below it.
  const side = featured ? rest.filter(t => t.status === 'active').slice(0, 2) : []
  const groups = ORDER.map(id => ({ id, name: catName(id), tools: rest.filter(t => t.category === id && !side.includes(t)) })).filter(g => g.tools.length)
  const allTile = <Link key="all" href="/tools" className="lp-tile lp-tile-all"><span className="lp-tile-ic"><LayoutGrid size={20} /></span><span className="lp-tile-tx"><strong>All tools</strong><em>See every tool in one place, with search.</em></span><ArrowRight size={16} className="lp-tile-go" aria-hidden="true" /></Link>
  const team = tools.filter(t => t.category === 'work')
  const popular = designer.filter(t => t.status === 'active').slice(0, 5)
  const liveTools = designer.filter(t => t.status === 'active').length
  const card = (t: (typeof tools)[number], cls = '') => t.status === 'active'
    ? <Link key={t.id} href={t.route} className={`lp-tile ${cls}`} data-cat={t.category}><span className="lp-tile-ic"><ToolIcon name={t.icon} size={cls ? 18 : 20} /></span><span className="lp-tile-tx">{!cls && <small>{catName(t.category).replace(/ Tools$/, '')}</small>}<strong>{t.name}</strong><em>{t.description}</em></span><ArrowRight size={16} className="lp-tile-go" aria-hidden="true" /></Link>
    : <span key={t.id} className={`lp-tile off ${cls}`} data-cat={t.category}><span className="lp-tile-ic"><ToolIcon name={t.icon} size={cls ? 18 : 20} /></span><span className="lp-tile-tx">{!cls && <small>{catName(t.category).replace(/ Tools$/, '')}</small>}<strong>{t.name}</strong><em>{t.description}</em></span><i>Soon</i></span>

  const numbers: [string, string, React.ReactNode][] = [
    [fmt(data ? liveTools : null), 'Free tools', <Wand2 key="i" size={18} />],
    [fmt(stats?.toolRuns), 'Tool runs in 30 days', <Zap key="i" size={18} />],
    [fmt(stats?.templates), 'Templates with AI metadata', <Sparkles key="i" size={18} />],
    [fmt(guideCount || null), 'Practical guides', <BookOpen key="i" size={18} />],
  ]

  return <main className="home lp lp2">
    {site?.announcement.show && site.announcement.text && !hidden && <div className="announce lp-announce" role="status"><span>{site.announcement.text}</span><button onClick={dismiss} aria-label="Hide this message"><X size={14} /></button></div>}

    <NewYearGreeting />
    <section className="lp-hero lp2-hero">
      <div className="lp2-glow" aria-hidden="true" />
      <NewYearPill />
      <p className="lp2-kicker"><Sparkles size={14} aria-hidden="true" /> Free · runs in your browser · no sign-up for most tools</p>
      <h1>Design tools that <span>just work</span></h1>
      <p className="lp-lead">Free image, design and Adobe Stock tools, right in your browser.</p>
      <button type="button" className="lp2-search" onClick={openSearch} aria-label="Search tools, guides and software">
        <Search size={19} aria-hidden="true" />
        <span>Search tools, guides and software…</span>
        <kbd><Command size={12} aria-hidden="true" /> K</kbd>
      </button>
      {!!popular.length && <nav className="lp2-chips" aria-label="Popular tools">
        <span>Popular:</span>
        {popular.map(t => <Link key={t.id} href={t.route} data-cat={t.category}><ToolIcon name={t.icon} size={14} /> {t.name.replace(/^Batch /, '')}</Link>)}
      </nav>}
      <div className="hero-cta">
        <Link href="/tools" className="btn primary">Browse all tools <ArrowRight size={16} aria-hidden="true" /></Link>
        <button className="btn ghost lp-k" onClick={openSearch}><Search size={15} aria-hidden="true" /> Search <kbd>Ctrl K</kbd></button>
      </div>
      <VisitCounter />
    </section>

    <div className="home-wrap lp-wrap">
      <section className="lp2-numbers" aria-label="BAPPI in numbers">
        {numbers.map(([value, label, icon]) => <div key={label} className="lp2-num"><span className="lp2-num-ic" aria-hidden="true">{icon}</span><strong>{value}</strong><span>{label}</span></div>)}
      </section>

      {/* Tools grouped by what they do: the featured generator first, then each category, team tools last. */}
      <section className="lp2-sec" aria-labelledby="lp2-tools">
        <div className="lp-sec-head"><div><h2 id="lp2-tools">Browse the tools</h2><p>Pick a tool and start. Your files stay on your computer.</p></div><Link href="/tools" className="lp-more">All tools <ArrowRight size={14} aria-hidden="true" /></Link></div>
        {!data ? <div className="lp-grid">{Array.from({ length: 6 }, (_, i) => <span key={i} className="skel lp-tile-skel" />)}</div>
          : <>
            {featured && <div className="lp-grid lp2-featured-row">
              <Link href={featured.route} className="lp-feature" data-cat={featured.category}>
                <span className="lp-feature-badge">Most used</span>
                <span className="lp-tile-ic"><ToolIcon name={featured.icon} size={24} /></span>
                <strong>{featured.name}</strong>
                <em>{featured.description}</em>
                <span className="lp-feature-cta">Open the generator <ArrowRight size={15} aria-hidden="true" /></span>
              </Link>
              <div className="lp2-feature-side">
                {side.map(t => card(t))}
              </div>
            </div>}
            {groups.map((g, gi) => <div key={g.id} className="lp2-group" data-cat={g.id}>
              <h3><span className="lp2-dot" aria-hidden="true" />{g.name}<em>{g.tools.length}</em></h3>
              <div className="lp-grid">{g.tools.map(t => card(t))}{gi === groups.length - 1 && allTile}</div>
            </div>)}
            {!groups.length && <div className="lp-grid lp2-all-row">{allTile}</div>}
            {!!team.length && <section className="lp-team">
              <h2>For the team</h2>
              <div className="lp-team-grid">{team.map(t => card(t, 'sm'))}</div>
            </section>}
          </>}
      </section>

      {!!news.length && <section className="lp2-sec" aria-labelledby="lp2-news">
        <div className="lp-sec-head"><div><h2 id="lp2-news">What’s new</h2><p>The latest updates on the site.</p></div></div>
        <div className="lp2-news">{news.map(n => {
          const inner = <><span className="lp2-news-ic" aria-hidden="true"><Bell size={16} /></span><span className="lp2-news-tx"><time dateTime={n.createdAt}>{dateText(n.createdAt)}</time><strong>{n.title}</strong>{n.body && <em>{n.body}</em>}</span>{n.link && <ArrowRight size={16} className="lp2-news-go" aria-hidden="true" />}</>
          return n.link ? <Link key={n.id} href={n.link} className="lp2-news-item">{inner}</Link> : <div key={n.id} className="lp2-news-item">{inner}</div>
        })}</div>
      </section>}

      {!!software?.items.length && <section className="lp-sec lp2-sec">
        <div className="lp-sec-head"><div><h2>Software Library</h2><p>Scripts, extensions and apps for designers.</p></div><Link href="/software-library" className="lp-more">Open <ArrowRight size={14} aria-hidden="true" /></Link></div>
        <div className="sl-grid">{software.items.map(i => <SoftwareCard key={i.id} item={i} />)}</div>
      </section>}

      {children}

      {site?.developer.show && <section className="lp-sec lp-dev lp2-dev" id="developer">
        <img src={site.developer.photoUrl || '/developer.jpg'} alt={site.developer.name} />
        <div>
          <p className="dev-kicker">Built by</p>
          <h2>{site.developer.name}</h2>
          {site.developer.role && <p className="dev-role">{site.developer.role}</p>}
          {site.developer.bio.split(/\n+/).filter(Boolean).map((line, i) => <p key={i} className="lp-dev-bio">{line}</p>)}
          {(site.developer.facebook || site.developer.youtube) && <div className="lp-social">
            {site.developer.youtube && <a href={site.developer.youtube} target="_blank" rel="noopener noreferrer" className="lp-yt"><YoutubeIcon /> YouTube</a>}
            {site.developer.facebook && <a href={site.developer.facebook} target="_blank" rel="noopener noreferrer" className="lp-fb"><FacebookIcon /> Facebook</a>}
          </div>}
        </div>
      </section>}
    </div>
  </main>
}

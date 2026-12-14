'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowRight, LayoutGrid, Search, X } from 'lucide-react'
import { SoftwareCard, type Card } from '@/components/SoftwareBits'
import '@/app/software-library/software.css'
import ToolIcon from '@/components/ToolIcon'
import { useTools, type ToolsData } from '@/components/useTools'
import VisitCounter from '@/components/VisitCounter'
import NewYearGreeting, { NewYearPill } from '@/components/NewYear'
import './home.css'

export type HomeSite = { developer: { show: boolean; name: string; role: string; bio: string; photoUrl: string; facebook?: string; youtube?: string }; footerText: string; announcement: { show: boolean; text: string } }


// Brand marks drawn inline (the icon library has no brand logos).
const FacebookIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.69.24 2.69.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z"/></svg>
const YoutubeIcon = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>

export type HomeSoftware = { items: Card[]; total: number }

// Rendered on the server with the tools, site text and software already filled in (app/page.tsx),
// then refreshed in the browser.
export default function Home({ initialTools, initialSite, initialSoftware, children }: { initialTools?: ToolsData | null; initialSite?: HomeSite | null; initialSoftware?: HomeSoftware | null; children?: React.ReactNode }) {
  const data = useTools(initialTools)
  const [site, setSite] = useState<HomeSite | null>(initialSite ?? null)
  const [hidden, setHidden] = useState(true)
  const [software, setSoftware] = useState<HomeSoftware | null>(initialSoftware ?? null)
  useEffect(() => {
    fetch('/api/site').then(r => r.json()).then(d => {
      setSite(d.site)
      try { setHidden(localStorage.getItem('jb-announce') === d.site?.announcement?.text) } catch { setHidden(false) }
    }).catch(() => {})
    fetch('/api/software?sort=updated').then(r => r.json()).then(d => setSoftware({ items: [...(d.featured ?? []), ...(d.items ?? [])].filter((x: Card, i: number, a: Card[]) => a.findIndex(y => y.id === x.id) === i).slice(0, 4), total: d.total ?? 0 })).catch(() => {})
  }, [])

  // A closed announcement stays closed until the admin writes a new one.
  const dismiss = () => { setHidden(true); try { localStorage.setItem('jb-announce', site?.announcement.text ?? '') } catch {} }

  const tools = data?.tools ?? []
  // Designer tools first (in category order), team tools in their own row at the end. The Adobe Stock tool,
  // the most used one, is the wide featured card.
  const ORDER = ['stock', 'image', 'design', 'file', 'productivity', 'utilities']
  const catName = (id: string) => (data?.categories ?? []).find(c => c.id === id)?.name.replace(/ Tools$/, '') ?? ''
  const designer = tools.filter(t => t.category !== 'work').sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category))
  const featured = designer.find(t => t.id === 'adobe-stock-metadata-generator' && t.status === 'active')
  const rest = designer.filter(t => t !== featured)
  const team = tools.filter(t => t.category === 'work')
  const card = (t: (typeof tools)[number], cls = '') => t.status === 'active'
    ? <Link key={t.id} href={t.route} className={`lp-tile ${cls}`} data-cat={t.category}><span className="lp-tile-ic"><ToolIcon name={t.icon} size={cls ? 18 : 20} /></span><span className="lp-tile-tx">{!cls && <small>{catName(t.category)}</small>}<strong>{t.name}</strong><em>{t.description}</em></span><ArrowRight size={16} className="lp-tile-go" aria-hidden="true" /></Link>
    : <span key={t.id} className={`lp-tile off ${cls}`} data-cat={t.category}><span className="lp-tile-ic"><ToolIcon name={t.icon} size={cls ? 18 : 20} /></span><span className="lp-tile-tx">{!cls && <small>{catName(t.category)}</small>}<strong>{t.name}</strong><em>{t.description}</em></span><i>Soon</i></span>

  return <main className="home lp">
    {site?.announcement.show && site.announcement.text && !hidden && <div className="announce lp-announce" role="status"><span>{site.announcement.text}</span><button onClick={dismiss} aria-label="Hide this message"><X size={14} /></button></div>}

    <NewYearGreeting />
    <section className="lp-hero">
      <NewYearPill />
      <h1>Design tools that <span>just work</span></h1>
      <p className="lp-lead">Free image, design and Adobe Stock tools, right in your browser.</p>
      <div className="hero-cta">
        <Link href="/tools" className="btn primary">Browse all tools <ArrowRight size={16} aria-hidden="true" /></Link>
        <button className="btn ghost lp-k" onClick={() => window.dispatchEvent(new Event('open-palette'))}><Search size={15} aria-hidden="true" /> Search <kbd>Ctrl K</kbd></button>
      </div>
      <VisitCounter />
    </section>

    <div className="home-wrap lp-wrap">
      {/* Tools grouped by what they do, in a centred column: designer tools first, team tools last. */}
      {!data ? <div className="lp-grid">{Array.from({ length: 6 }, (_, i) => <span key={i} className="skel lp-tile-skel" />)}</div>
        : <>
          <div className="lp-grid">
            {featured && <Link href={featured.route} className="lp-feature" data-cat={featured.category}>
              <span className="lp-feature-badge">Most used</span>
              <span className="lp-tile-ic"><ToolIcon name={featured.icon} size={24} /></span>
              <strong>{featured.name}</strong>
              <em>{featured.description}</em>
              <span className="lp-feature-cta">Open the generator <ArrowRight size={15} aria-hidden="true" /></span>
            </Link>}
            {rest.map(t => card(t))}
            <Link href="/tools" className="lp-tile lp-tile-all"><span className="lp-tile-ic"><LayoutGrid size={20} /></span><span className="lp-tile-tx"><strong>All tools</strong><em>See every tool in one place, with search.</em></span><ArrowRight size={16} className="lp-tile-go" aria-hidden="true" /></Link>
          </div>
          {!!team.length && <section className="lp-team">
            <h2>For the team</h2>
            <div className="lp-team-grid">{team.map(t => card(t, 'sm'))}</div>
          </section>}
        </>}

      {!!software?.items.length && <section className="lp-sec">
        <div className="lp-sec-head"><h2>Software Library</h2><Link href="/software-library" className="lp-more">Open <ArrowRight size={14} aria-hidden="true" /></Link></div>
        <div className="sl-grid">{software.items.map(i => <SoftwareCard key={i.id} item={i} />)}</div>
      </section>}

      {site?.developer.show && <section className="lp-sec lp-dev" id="developer">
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

      {children}
    </div>
  </main>
}

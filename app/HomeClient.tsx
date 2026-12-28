'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight } from '@/components/icons/ArrowRight'
import { BadgeCheck } from '@/components/icons/BadgeCheck'
import { BookOpen } from '@/components/icons/BookOpen'
import { Command } from '@/components/icons/Command'
import { Contrast } from '@/components/icons/Contrast'
import { FileCode2 } from '@/components/icons/FileCode2'
import { PictureInPicture2 } from '@/components/icons/PictureInPicture2'
import { Play } from '@/components/icons/Play'
import { RefreshCcw } from '@/components/icons/RefreshCcw'
import { Search } from '@/components/icons/Search'
import { Sparkles } from '@/components/icons/Sparkles'
import { Table2 } from '@/components/icons/Table2'
import { Tags } from '@/components/icons/Tags'
import { Wand2 } from '@/components/icons/Wand2'
import { X } from '@/components/icons/X'
import { Zap } from '@/components/icons/Zap'
import AppDownloads from '@/components/AppDownloads'
import OnlineNow from '@/components/LiveUsers'
import ToolIcon from '@/components/ToolIcon'
import { useTools, type ToolsData } from '@/components/useTools'
import NewYearGreeting from '@/components/NewYear'
import type { HomeStats } from '@/lib/home-stats'
import './home.css'

export type HomeSite = { developer: { show: boolean; name: string; role: string; bio: string; photoUrl: string; facebook?: string; youtube?: string }; footerText: string; announcement: { show: boolean; text: string } }
export type { HomeStats }

// Brand marks drawn inline (the icon library has no brand logos).
const FacebookIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.69.24 2.69.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z"/></svg>
const YoutubeIcon = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>

const fmt = (n: number | null | undefined) => typeof n === 'number' ? new Intl.NumberFormat('en').format(n) : '—'

// Every tool on the home page, in the order people use them. `id` ties a tile to the registry, so a tool the admin
// hides or pauses leaves the home page too.
type Tile = { id?: string; name: string; text: string; href: string; color: string; icon: React.ReactNode; plain?: boolean }
const TILES: Tile[] = [
  { id: 'adobe-stock-metadata-generator', name: 'Metadata', text: 'AI title and up to 40 keywords', href: '/metadata', color: '#a5abff', icon: <Tags size={22} /> },
  { name: 'File Review', text: 'Red marks on every problem', href: '/file-review', color: '#ff8f9a', icon: <BadgeCheck size={22} /> },
  { id: 'adobe-stock-template-csv', name: 'Batch CSV', text: 'The Adobe Stock form from a folder', href: '/batch', color: '#f6b24a', icon: <Table2 size={22} /> },
  { id: 'black-and-white-converter', name: 'Black & White', text: 'Many images at once', href: '/tools/black-and-white-converter', color: '#cfd3f5', icon: <Contrast size={22} /> },
  { id: 'image-format-converter', name: 'Change format', text: 'JPG, PNG and WebP', href: '/tools/image-format-converter', color: '#5fd0ee', icon: <RefreshCcw size={22} /> },
  { name: 'Illustrator script', text: 'Fixes and cleanup in one panel', href: '/scripts', color: '#5fdca6', icon: <FileCode2 size={22} />, plain: true },
  { name: 'ReelFly', text: 'A floating video player for Chrome', href: '/extensions', color: '#ee9bf2', icon: <PictureInPicture2 size={22} />, plain: true },
]

// A demo video: the picture until it is clicked, then it plays in place.
function Demo({ file, name, note, href }: { file: string; name: string; note?: string; href: string }) {
  const [on, setOn] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  return <div className="hv-card">
    <div className="hv-frame">
      <video ref={video} muted loop playsInline controls={on} preload="none" poster={`/videos/tools/${file}.jpg`} width={1280} height={720} aria-label={`How ${name} works`}><source src={`/videos/tools/${file}.mp4`} type="video/mp4" /></video>
      {!on && <button type="button" aria-label={`Play the ${name} video`} onClick={() => { setOn(true); void video.current?.play().catch(() => {}) }}><span><Play size={26} fill="currentColor" aria-hidden="true" /></span></button>}
    </div>
    <p><Link href={href}>{name}</Link>{note && <span>{note}</span>}</p>
  </div>
}

// Rendered on the server with the tools, site text and numbers already filled in (app/page.tsx),
// then refreshed in the browser.
export default function Home({ initialTools, initialSite, initialStats, guideCount = 0, guides = [] }: { initialTools?: ToolsData | null; initialSite?: HomeSite | null; initialStats?: HomeStats | null; guideCount?: number; guides?: { slug: string; title: string; text: string }[] }) {
  const data = useTools(initialTools)
  const [site, setSite] = useState<HomeSite | null>(initialSite ?? null)
  const [hidden, setHidden] = useState(true)
  const [stats, setStats] = useState<HomeStats | null>(initialStats ?? null)
  useEffect(() => {
    fetch('/api/site').then(r => r.json()).then(d => {
      setSite(d.site)
      try { setHidden(localStorage.getItem('jb-announce') === d.site?.announcement?.text) } catch { setHidden(false) }
    }).catch(() => {})
    // The numbers strip refreshes every 30 seconds while the page is in view.
    const poll = () => { if (document.visibilityState !== 'hidden') fetch('/api/stats').then(r => r.ok ? r.json() : null).then(d => { if (d && 'templates' in d) setStats(d) }).catch(() => {}) }
    const timer = window.setInterval(poll, 30000)
    return () => window.clearInterval(timer)
  }, [])

  // A closed announcement stays closed until the admin writes a new one.
  const dismiss = () => { setHidden(true); try { localStorage.setItem('jb-announce', site?.announcement.text ?? '') } catch {} }
  const openSearch = () => window.dispatchEvent(new Event('open-palette'))

  const tools = data?.tools ?? []
  const ORDER = ['stock', 'image', 'design', 'file', 'productivity', 'utilities']
  const catName = (id: string) => (data?.categories ?? []).find(c => c.id === id)?.name ?? ''
  const designer = tools.filter(t => t.category !== 'work').sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category))
  const team = tools.filter(t => t.category === 'work')
  // The first HTML already has the registry; while it is missing, every tile shows.
  const tiles = TILES.filter(t => !t.id || !data || designer.some(d => d.id === t.id && d.status === 'active'))
  const has = (id: string) => tiles.some(t => t.id === id)
  const card = (t: (typeof tools)[number], cls = '') => t.status === 'active'
    ? <Link key={t.id} href={t.route} className={`lp-tile ${cls}`} data-cat={t.category}><span className="lp-tile-ic"><ToolIcon name={t.icon} size={cls ? 18 : 20} /></span><span className="lp-tile-tx">{!cls && <small>{catName(t.category).replace(/ Tools$/, '')}</small>}<strong>{t.name}</strong><em>{t.description}</em></span><ArrowRight size={16} className="lp-tile-go" aria-hidden="true" /></Link>
    : <span key={t.id} className={`lp-tile off ${cls}`} data-cat={t.category}><span className="lp-tile-ic"><ToolIcon name={t.icon} size={cls ? 18 : 20} /></span><span className="lp-tile-tx">{!cls && <small>{catName(t.category).replace(/ Tools$/, '')}</small>}<strong>{t.name}</strong><em>{t.description}</em></span><i>Soon</i></span>

  const numbers: [string, string, React.ReactNode][] = [
    [fmt(tiles.length), 'Free tools', <Wand2 key="i" size={18} />],
    [fmt(stats?.toolRuns), 'Tool runs in 30 days', <Zap key="i" size={18} />],
    [fmt(stats?.templates), 'Templates with AI metadata', <Sparkles key="i" size={18} />],
    [fmt(guideCount || null), 'Practical guides', <BookOpen key="i" size={18} />],
  ]

  return <main className="home lp lp2">
    {site?.announcement.show && site.announcement.text && !hidden && <div className="announce lp-announce" role="status"><span>{site.announcement.text}</span><button onClick={dismiss} aria-label="Hide this message"><X size={14} /></button></div>}

    <NewYearGreeting />
    <section className="lp-hero lp2-hero">
      <div className="lp2-glow" aria-hidden="true" />
      <h1>Design tools<br />that <span>just work</span></h1>
      <div className="hero-cta"><Link href="/tools" className="btn primary">Browse all tools <ArrowRight size={16} aria-hidden="true" /></Link></div>
      {/* The tool icons float around the headline; on small screens they are a row under the button. */}
      <nav className="hf" aria-label="Tools">
        {tiles.filter(t => t.name !== 'ReelFly').map(t => {
          const p = { href: t.href, className: 'hf-i', title: t.name, 'aria-label': t.name, style: { '--c': t.color } as React.CSSProperties }
          return t.plain ? <a key={t.name} {...p}>{t.icon}</a> : <Link key={t.name} {...p}>{t.icon}</Link>
        })}
      </nav>
    </section>

    <div className="home-wrap lp-wrap">
      {/* BAPPI apps for PC and phone, right under the headline (owner's ask, 28 Dec 2026); hidden inside the apps */}
      <section className="lp2-apps" aria-labelledby="home-apps">
        <h2 id="home-apps">BAPPI app download korun</h2>
        <AppDownloads />
      </section>

      <section className="lp2-numbers" aria-label="BAPPI in numbers">
        {numbers.map(([value, label, icon]) => <div key={label} className="lp2-num"><span className="lp2-num-ic" aria-hidden="true">{icon}</span><strong>{value}</strong><span>{label}</span></div>)}
      </section>

      <section className="lp2-sec" aria-labelledby="home-videos">
        <h2 className="hv-title" id="home-videos">See it work</h2>
        <div className="hv-grid">
          {has('adobe-stock-metadata-generator') && <Demo file="metadata-demo" name="Metadata" note="Folder in, keywords in the files" href="/metadata" />}
          <div className="hv-side">
            {has('black-and-white-converter') && <Demo file="black-and-white-converter-demo" name="Black & White" href="/tools/black-and-white-converter" />}
            {has('image-format-converter') && <Demo file="image-format-converter-demo" name="Change format" href="/tools/image-format-converter" />}
          </div>
        </div>
      </section>

      <section className="lp2-sec" aria-labelledby="home-tools">
        <h2 className="hv-title" id="home-tools">All tools</h2>
        <div className="ht-grid">
          {tiles.map(t => {
            const inner = <><span className="ht-ic" style={{ '--c': t.color } as React.CSSProperties} aria-hidden="true">{t.icon}</span><span><strong>{t.name}</strong>{t.text}</span></>
            // Scripts and Extensions read their list from the address when the page loads, so they are plain links.
            return t.plain ? <a key={t.name} href={t.href}>{inner}</a> : <Link key={t.name} href={t.href}>{inner}</Link>
          })}
          <Link href="/guides"><span className="ht-ic" style={{ '--c': '#c5c9ea' } as React.CSSProperties} aria-hidden="true"><BookOpen size={22} /></span><span><strong>Guides</strong>{guideCount || ''} short, practical guides</span></Link>
        </div>
      </section>

      {guides.length > 0 && <section className="lp2-sec" aria-labelledby="home-guides">
        <h2 className="hv-title" id="home-guides">Guides from our own work</h2>
        <div className="hg-grid">{guides.map(g => <Link key={g.slug} href={`/guides/${g.slug}`}><strong>{g.title}</strong><span>{g.text}</span></Link>)}</div>
      </section>}

      {!!team.length && <section className="lp2-sec lp-team">
        <h2 className="hv-title">For the team</h2>
        <div className="lp-team-grid">{team.map(t => card(t, 'sm'))}</div>
      </section>}

      <OnlineNow />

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
            <Link href="/about-me">More about me <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>}
        </div>
      </section>}
    </div>
  </main>
}

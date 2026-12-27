'use client'

import { useEffect, useState } from 'react'
import { Check } from '@/components/icons/Check'
import { ChevronLeft } from '@/components/icons/ChevronLeft'
import { ChevronRight } from '@/components/icons/ChevronRight'
import { Puzzle } from '@/components/icons/Puzzle'
import { Share2 } from '@/components/icons/Share2'
import { formatDate, mediaUrl, SoftwareCard, SoftwareIcon, type Card } from '@/components/SoftwareBits'

type Item = Card & { description: string; developer: string; website: string; sourceNote: string; requirements: string; installSteps: string; changelog: string; screenshotCount: number; status: string }
type Option = { id: number; kind: 'drive' | 'external'; url?: string; version: string }

// The page for a browser extension, laid out like a store listing: name and "Add to Chrome" on top,
// tags, a large screenshot viewer with thumbnails, then the overview and the details.
export default function ExtensionView({ item, variants, related }: { item: Item; variants: Option[]; related: Item[] }) {
  const [shot, setShot] = useState(0)
  const [shared, setShared] = useState(false)
  const count = item.screenshotCount
  const store = variants.find(v => v.kind === 'external' && v.url)
  // Extra tags come from the "Source note" field in the admin, written as "Category: Entertainment, Productivity".
  const tags = ['Extension', ...((item.sourceNote.match(/category:\s*(.+)/i)?.[1] ?? '').split(',').map(t => t.trim()).filter(Boolean))]

  // The menu can't tell from the address that this is an extension, so tell it.
  useEffect(() => { window.dispatchEvent(new CustomEvent('nav-tab', { detail: 'extensions' })) }, [])
  useEffect(() => {
    if (count < 2) return
    const keys = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea')) return
      if (e.key === 'ArrowRight') setShot(s => (s + 1) % count)
      if (e.key === 'ArrowLeft') setShot(s => (s - 1 + count) % count)
    }
    window.addEventListener('keydown', keys); return () => window.removeEventListener('keydown', keys)
  }, [count])

  const share = async () => {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ title: item.name, text: item.shortDesc, url })
      else { await navigator.clipboard.writeText(url); setShared(true); setTimeout(() => setShared(false), 2000) }
    } catch { /* closed the share sheet */ }
  }

  return <main className="home">
    <div className="ex-wrap">
      <nav className="sl-crumb" aria-label="Breadcrumb"><a href="/software-library?cat=extensions&all=1"><Puzzle size={14} aria-hidden="true" /> Extensions</a></nav>
      {item.status !== 'published' && <p className="sl-msg" style={{ marginTop: 12 }}>Preview: this listing is a draft and only admins can see it.</p>}

      <header className="ex-head">
        <SoftwareIcon item={item} size="xl" />
        <h1>{item.name}</h1>
        {store
          ? <a className="ex-add" href={store.url} target="_blank" rel="noopener">Add to Chrome</a>
          : <span className="ex-add off">Coming soon</span>}
      </header>
      <button className="ex-share" onClick={share}>{shared ? <Check size={17} aria-hidden="true" /> : <Share2 size={17} aria-hidden="true" />} {shared ? 'Link copied' : 'Share'}</button>
      <div className="ex-tags">{tags.map(t => <span key={t}>{t}</span>)}</div>

      {count > 0 && <section className="ex-gallery" aria-label="Screenshots">
        <div className="ex-stage">
          {count > 1 && <button className="ex-arrow prev" onClick={() => setShot(s => (s - 1 + count) % count)} aria-label="Previous screenshot"><ChevronLeft size={26} /></button>}
          <img src={mediaUrl(item.id, shot, item.updatedAt)} alt={`${item.name} screenshot ${shot + 1} of ${count}`} />
          {count > 1 && <button className="ex-arrow next" onClick={() => setShot(s => (s + 1) % count)} aria-label="Next screenshot"><ChevronRight size={26} /></button>}
        </div>
        {count > 1 && <div className="ex-thumbs">
          {Array.from({ length: count }, (_, i) => <button key={i} className={i === shot ? 'on' : ''} onClick={() => setShot(i)} aria-label={`Show screenshot ${i + 1}`} aria-current={i === shot}>
            <img src={mediaUrl(item.id, i, item.updatedAt)} alt="" loading="lazy" />
          </button>)}
        </div>}
      </section>}

      <section className="ex-sec">
        <h2>Overview</h2>
        {item.shortDesc && <p className="ex-lead">{item.shortDesc}</p>}
        {item.description && <p className="ex-prose">{item.description}</p>}
      </section>

      {item.installSteps && <section className="ex-sec"><h2>How to install</h2><p className="ex-prose">{item.installSteps}</p></section>}
      {item.changelog && <section className="ex-sec"><h2>What’s new</h2><p className="ex-prose">{item.changelog}</p></section>}

      <section className="ex-sec">
        <h2>Details</h2>
        <dl className="ex-details">
          {(item.version || store?.version) && <div><dt>Version</dt><dd>{item.version || store?.version}</dd></div>}
          <div><dt>Updated</dt><dd>{formatDate(item.updatedAt)}</dd></div>
          {item.requirements && <div><dt>Works with</dt><dd>{item.requirements}</dd></div>}
          <div><dt>Price</dt><dd>{item.license === 'Paid Software' ? 'Paid' : 'Free'}</dd></div>
          {item.developer && <div><dt>Developer</dt><dd>{item.website ? <a href={item.website} target="_blank" rel="noopener noreferrer">{item.developer}</a> : item.developer}</dd></div>}
          {store && <div><dt>Get it from</dt><dd><a href={store.url} target="_blank" rel="noopener">Chrome Web Store</a></dd></div>}
        </dl>
      </section>

      {related.length > 0 && <section className="ex-sec"><h2>More extensions</h2><div className="sl-grid">{related.map(r => <SoftwareCard key={r.id} item={{ ...r, os: [], size: null, official: false, options: 0 }} category="Extensions" />)}</div></section>}
    </div>
  </main>
}

import Link from 'next/link'
import HomeClient, { type HomeSite, type HomeSoftware } from './HomeClient'
import { getSite } from '@/lib/site'
import { publicTools } from '@/lib/public-tools'
import { softwareFirstPage } from '@/lib/software-public'
import { GUIDES } from '@/lib/guides'
import { homeNews, homeStats } from '@/lib/home-stats'
import type { Card } from '@/components/SoftwareBits'

export const dynamic = 'force-dynamic'

// The home page is rendered on the server with the tools, the software and the site text already in
// the HTML, then the browser takes over (HomeClient).
export default async function Page() {
  const [tools, site, software, stats, news] = await Promise.all([publicTools(), getSite().catch(() => null), softwareFirstPage(), homeStats(), homeNews(3)])
  const initialSoftware: HomeSoftware | null = software
    ? { items: [...(software.featured ?? []), ...(software.items ?? [])].filter((x: Card, i: number, a: Card[]) => a.findIndex(y => y.id === x.id) === i).slice(0, 4), total: software.total ?? 0 }
    : null
  const initialSite: HomeSite | null = site ? { developer: site.developer, footerText: site.footerText, announcement: site.announcement } : null
  return <HomeClient initialTools={tools} initialSite={initialSite} initialSoftware={initialSoftware} initialStats={stats} news={news} guideCount={GUIDES.length}>
    <section className="home-about lp2-about">
      <h2>Free tools for designers and stock contributors</h2>
      <p>BAPPI is a growing collection of free tools for everyday design work. Compress, resize and convert images, turn photos black and white, build colour palettes and type scales, and open ZIP files, all without installing anything. The image and file tools run inside your browser, so your files are never uploaded to a server.</p>
      <h3>Made for Adobe Stock contributors</h3>
      <p>The <Link href="/tools/adobe-stock-metadata-generator">Adobe Stock Metadata Generator</Link> writes titles and ordered keywords for design templates in batches, and in Chrome or Edge it can save the metadata straight into your files. It comes from years of preparing templates for stock sites, where good metadata decides whether buyers ever find a file.</p>
      <h3>Learn as you go</h3>
      <p>Every tool page explains how to use it, with tips and answers to common questions. The <Link href="/guides">guides</Link> go further, with practical articles such as:</p>
      <ul className="guide-list lp2-guides">
        {GUIDES.slice(0, 4).map(g => <li key={g.slug}><Link href={`/guides/${g.slug}`}>{g.title}</Link><p>{g.description}</p></li>)}
      </ul>
      <p><Link href="/guides">See all guides</Link> · <Link href="/about">About BAPPI</Link> · <Link href="/contact">Contact</Link></p>
    </section>
  </HomeClient>
}

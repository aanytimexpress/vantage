import type { Metadata } from 'next'
import { pageMeta } from '@/lib/seo'
import HomeClient, { type HomeSite } from './HomeClient'
import { getSite } from '@/lib/site'
import { publicTools } from '@/lib/public-tools'
import { GUIDES } from '@/lib/guides'
import { homeStats } from '@/lib/home-stats'
import StructuredData from '@/components/StructuredData'
import { homeData } from '@/lib/structured-data'

// The guides shown on the home page: the ones about our own daily work first.
const PICKS = ['adobe-stock-thumbnail-and-preview-sizes', 'illustrator-ait-settings-for-adobe-stock', 'indesign-indt-template-check', 'why-stock-files-get-rejected', 'adobe-stock-titles-and-keywords', 'rgb-vs-cmyk']

export const metadata: Metadata = pageMeta('/', 'Free tools for template designers: Adobe Stock titles and keywords, a template checker, Illustrator scripts and image converters, plus guides from daily stock work.')
export const dynamic = 'force-dynamic'

// The home page is rendered on the server with the tools and the site text already in
// the HTML, then the browser takes over (HomeClient).
export default async function Page() {
  const [tools, site, stats] = await Promise.all([publicTools(), getSite().catch(() => null), homeStats()])
  const initialSite: HomeSite | null = site ? { developer: site.developer, footerText: site.footerText, announcement: site.announcement } : null
  const guides = PICKS.map(s => GUIDES.find(g => g.slug === s)).filter(g => !!g).map(g => ({ slug: g.slug, title: g.title, text: g.description }))
  return <><HomeClient initialTools={tools} initialSite={initialSite} initialStats={stats} guideCount={GUIDES.length} guides={guides} /><StructuredData data={homeData()} /></>
}

import HomeClient, { type HomeSite } from './HomeClient'
import { getSite } from '@/lib/site'
import { publicTools } from '@/lib/public-tools'
import { GUIDES } from '@/lib/guides'
import { homeStats } from '@/lib/home-stats'

export const dynamic = 'force-dynamic'

// The home page is rendered on the server with the tools and the site text already in
// the HTML, then the browser takes over (HomeClient).
export default async function Page() {
  const [tools, site, stats] = await Promise.all([publicTools(), getSite().catch(() => null), homeStats()])
  const initialSite: HomeSite | null = site ? { developer: site.developer, footerText: site.footerText, announcement: site.announcement } : null
  return <HomeClient initialTools={tools} initialSite={initialSite} initialStats={stats} guideCount={GUIDES.length} />
}

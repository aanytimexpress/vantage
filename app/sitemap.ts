import type { MetadataRoute } from 'next'
import { sql } from '@/lib/db'
import { GUIDES } from '@/lib/guides'
import { publicTools } from '@/lib/public-tools'
import { TOOLS } from '@/lib/tools'

const BASE = 'https://bappi.online'
export const dynamic = 'force-dynamic'

// The day the words on a page last really changed. Google stops trusting dates that always say "today".
const CHANGED: Record<string, string> = {
  '/': '2026-12-28', '/tools': '2026-12-31', '/file-review': '2026-12-24', '/scripts': '2026-12-28', '/about': '2026-12-28', '/about-me': '2026-12-28', '/contact': '2026-12-14', '/privacy': '2026-12-31', '/terms': '2026-12-31',
  '/tools/black-and-white-converter': '2026-12-28', '/tools/image-format-converter': '2026-12-28', '/tools/image-resizer': '2026-12-28', '/tools/image-compressor': '2026-12-28', '/tools/typography-tools': '2026-12-28',
}

// /extensions is left out: while there is one extension it sends visitors straight to that extension's page.
// Public pages for search engines: tools, guides, software and the about and legal pages. Team and account pages are
// left out, and so are tools that are switched off and that no guide sends readers to.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const shown = new Set((await publicTools().catch(() => null))?.tools.map(t => t.id))
  const newest = GUIDES.map(g => g.updated ?? g.date).sort().at(-1)!
  const pages: MetadataRoute.Sitemap = [
    ...['/', '/tools', '/file-review', '/scripts', '/about', '/about-me', '/contact', '/privacy', '/terms'].map(p => ({ url: `${BASE}${p}`, lastModified: CHANGED[p] })),
    { url: `${BASE}/guides`, lastModified: newest },
    ...TOOLS.filter(t => (t.route.startsWith('/tools/') || t.route === '/metadata') && t.status === 'active' && (!shown.size || shown.has(t.id) || GUIDES.some(g => g.tools.includes(t.id)))).map(t => ({ url: `${BASE}${t.route}`, lastModified: CHANGED[t.route] ?? t.updatedAt })),
    ...GUIDES.map(g => ({ url: `${BASE}/guides/${g.slug}`, lastModified: g.updated ?? g.date })),
  ]
  try {
    const rows = await sql()`SELECT slug, updated_at FROM software_items WHERE status = 'published'`
    for (const r of rows) pages.push({ url: `${BASE}/software-library/${r.slug as string}`, lastModified: new Date(r.updated_at as string).toISOString().slice(0, 10) })
  } catch {}
  return pages
}

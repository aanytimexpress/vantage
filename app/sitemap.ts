import type { MetadataRoute } from 'next'
import { sql } from '@/lib/db'
import { GUIDES } from '@/lib/guides'
import { TOOLS } from '@/lib/tools'

const BASE = 'https://bappi.online'
export const dynamic = 'force-dynamic'

// Public pages for search engines: tools, guides, software and the about and legal pages.
// Team and account pages are left out.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()
  const pages: MetadataRoute.Sitemap = [
    { url: `${BASE}/`, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: `${BASE}/tools`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/guides`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    ...['/software-library?cat=scripts', '/portfolio', '/about', '/contact', '/privacy', '/terms'].map(path => ({ url: `${BASE}${path}`, lastModified: now, changeFrequency: 'monthly' as const, priority: 0.5 })),
    ...TOOLS.filter(t => (t.route.startsWith('/tools/') || t.route === '/metadata') && t.status === 'active').map(t => ({ url: `${BASE}${t.route}`, lastModified: new Date(t.updatedAt), changeFrequency: 'monthly' as const, priority: 0.8 })),
    ...GUIDES.map(g => ({ url: `${BASE}/guides/${g.slug}`, lastModified: new Date(g.date), changeFrequency: 'monthly' as const, priority: 0.7 })),
  ]
  try {
    const rows = await sql()`SELECT slug, updated_at FROM software_items WHERE status = 'published'`
    for (const r of rows) pages.push({ url: `${BASE}/software-library/${r.slug as string}`, lastModified: new Date(r.updated_at as string), changeFrequency: 'monthly', priority: 0.5 })
  } catch {}
  return pages
}

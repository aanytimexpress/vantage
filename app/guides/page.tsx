import type { Metadata } from 'next'
import { pageMeta } from '@/lib/seo'
import Link from 'next/link'
import { GUIDES, GUIDE_AUTHOR } from '@/lib/guides'

const feed = { types: { 'application/rss+xml': '/guides/feed.xml' } }
const meta = pageMeta('/guides', 'Practical guides for designers and Adobe Stock contributors: metadata, templates, image formats, compression, sizes, colour and typography.')
export const metadata: Metadata = { ...meta, alternates: { ...meta.alternates, ...feed } }

export default function Page() {
  return <main className="home">
    <article className="site-prose" style={{ paddingTop: 56 }}>
      <h1>Guides</h1>
      <p className="site-lead">Practical, plain-language guides for designers and stock contributors, written by {GUIDE_AUTHOR}. Each guide links to a free tool that helps you put it into practice.</p>
      <ul className="guide-list">
        {GUIDES.map(g => <li key={g.slug}><Link href={`/guides/${g.slug}`}>{g.title}</Link><p>{g.description}</p></li>)}
      </ul>
    </article>
  </main>
}

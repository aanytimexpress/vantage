import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import StructuredData from '@/components/StructuredData'
import { GUIDES, GUIDE_AUTHOR, guideBySlug, parseBody, relatedGuides, wordCount } from '@/lib/guides'
import { pageMeta } from '@/lib/seo'
import { guideData } from '@/lib/structured-data'
import { TOOLS } from '@/lib/tools'

export const dynamicParams = false
export const generateStaticParams = () => GUIDES.map(g => ({ slug: g.slug }))

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const guide = guideBySlug((await params).slug)
  return guide ? pageMeta(`/guides/${guide.slug}`, guide.description, { type: 'article', published: guide.date, modified: guide.updated ?? guide.date }) : {}
}

// [text](/address) in a guide becomes a link.
const linked = (text: string) => text.split(/(\[[^\]]+\]\([^)\s]+\))/).map((part, i) => { const m = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/); return !m ? part : m[2].startsWith('/') ? <Link key={i} href={m[2]}>{m[1]}</Link> : <a key={i} href={m[2]} target="_blank" rel="noopener noreferrer">{m[1]}</a> })

const dateText = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const guide = guideBySlug((await params).slug)
  if (!guide) notFound()
  const tools = TOOLS.filter(t => guide.tools.includes(t.id))
  const others = relatedGuides(guide), blocks = parseBody(guide.body)
  return <main className="home">
    <article className="site-prose" style={{ paddingTop: 56 }}>
      <p className="site-meta"><Link href="/guides">Guides</Link></p>
      <h1>{guide.title}</h1>
      <p className="site-meta">By <Link href="/about">{GUIDE_AUTHOR}</Link> · {guide.updated && guide.updated !== guide.date ? `Updated ${dateText(guide.updated)}` : dateText(guide.date)} · {Math.max(2, Math.round(wordCount(guide.body) / 220))} min read</p>
      {blocks.map((b, i) => b.kind === 'img' ? <figure key={i}><img src={b.src} alt={b.alt} width={b.width} height={b.height} loading="lazy" />{b.caption && <figcaption>{b.caption}</figcaption>}</figure> : b.kind === 'h2' ? <h2 key={i}>{b.text}</h2> : b.kind === 'ul' ? <ul key={i}>{b.items.map((li, j) => <li key={j}>{linked(li)}</li>)}</ul> : <p key={i}>{linked(b.text)}</p>)}
      {!!tools.length && <>
        <h2>Try it</h2>
        <ul>{tools.map(t => <li key={t.id}><Link href={t.route}>{t.name}</Link>: {t.description}</li>)}</ul>
      </>}
      <aside className="guide-author">
        <img src="/developer.jpg" alt={GUIDE_AUTHOR} width={64} height={64} loading="lazy" />
        <p><strong>{GUIDE_AUTHOR}</strong>Senior graphic designer, in the field since 2017. He makes design templates for stock sites with his team and built the tools on this site for that work. <Link href="/about">More about BAPPI</Link></p>
      </aside>
      <h2>More guides</h2>
      <ul>{others.map(g => <li key={g.slug}><Link href={`/guides/${g.slug}`}>{g.title}</Link></li>)}</ul>
    </article>
    <StructuredData data={guideData(guide, blocks.flatMap(b => b.kind === 'img' ? [b.src] : []))} />
  </main>
}

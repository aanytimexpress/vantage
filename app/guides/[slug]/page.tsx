import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { GUIDES, GUIDE_AUTHOR, guideBySlug, parseBody, wordCount } from '@/lib/guides'
import { TOOLS } from '@/lib/tools'

export const dynamicParams = false
export const generateStaticParams = () => GUIDES.map(g => ({ slug: g.slug }))

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const guide = guideBySlug((await params).slug)
  return guide ? { title: guide.title, description: guide.description, openGraph: { type: 'article', title: guide.title, description: guide.description } } : {}
}

const dateText = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const guide = guideBySlug((await params).slug)
  if (!guide) notFound()
  const tools = TOOLS.filter(t => guide.tools.includes(t.id))
  const others = GUIDES.filter(g => g.slug !== guide.slug).slice(0, 3)
  return <main className="home">
    <article className="site-prose" style={{ paddingTop: 56 }}>
      <p className="site-meta"><Link href="/guides">Guides</Link></p>
      <h1>{guide.title}</h1>
      <p className="site-meta">By {GUIDE_AUTHOR} · {dateText(guide.date)} · {Math.max(2, Math.round(wordCount(guide.body) / 220))} min read</p>
      {parseBody(guide.body).map((b, i) => b.kind === 'h2' ? <h2 key={i}>{b.text}</h2> : b.kind === 'ul' ? <ul key={i}>{b.items.map((li, j) => <li key={j}>{li}</li>)}</ul> : <p key={i}>{b.text}</p>)}
      {!!tools.length && <>
        <h2>Try it</h2>
        <ul>{tools.map(t => <li key={t.id}><Link href={t.route}>{t.name}</Link>: {t.description}</li>)}</ul>
      </>}
      <h2>More guides</h2>
      <ul>{others.map(g => <li key={g.slug}><Link href={`/guides/${g.slug}`}>{g.title}</Link></li>)}</ul>
    </article>
  </main>
}

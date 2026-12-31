import { GUIDES } from '@/lib/guides'

// RSS feed of the guides, for feed readers and sites that pick up new posts (Pinterest, Bing and others).
export const dynamic = 'force-static'
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export function GET() {
  const items = [...GUIDES].sort((a, b) => b.date.localeCompare(a.date)).map(g => `<item><title>${esc(g.title)}</title><link>https://bappi.online/guides/${g.slug}</link><guid>https://bappi.online/guides/${g.slug}</guid><pubDate>${new Date(`${g.date}T06:00:00Z`).toUTCString()}</pubDate><description>${esc(g.description)}</description></item>`)
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>BAPPI guides</title><link>https://bappi.online/guides</link><atom:link href="https://bappi.online/guides/feed.xml" rel="self" type="application/rss+xml"/><description>Practical guides for designers and Adobe Stock contributors.</description><language>en</language>${items.join('')}</channel></rss>`, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } })
}

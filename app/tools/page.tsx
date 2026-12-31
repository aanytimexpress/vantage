import type { Metadata } from 'next'
import Link from 'next/link'
import ToolsClient from './ToolsClient'
import { publicTools } from '@/lib/public-tools'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Free tools for designers and stock contributors', description: 'Free tools for template designers: a batch black and white converter, an image format converter and an Adobe Stock title and keyword generator, each with a how-to.' }

// Rendered on the server with the tool list in the HTML; the browser adds search and filters.
export default async function Page() {
  const tools = await publicTools()
  return <>
    <ToolsClient initial={tools} />
    <section className="site-prose">
      <h2>About these tools</h2>
      <p>All tools are free. The image and file tools work inside your browser, so your files stay on your computer and nothing is uploaded. Each tool page explains how to use it, with tips and answers to common questions.</p>
      <ul>{tools.tools.filter(t => t.category !== 'work').map(t => <li key={t.id}><Link href={t.route}>{t.name}</Link>: {t.description}</li>)}</ul>
      <p>New to image formats or stock metadata? Start with the <Link href="/guides">guides</Link>.</p>
    </section>
  </>
}

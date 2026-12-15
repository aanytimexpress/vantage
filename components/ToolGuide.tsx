import Link from 'next/link'
import { TOOL_GUIDES } from '@/lib/tool-guides'
import { guidesForTool } from '@/lib/guides'
import { TOOLS } from '@/lib/tools'

// Tools with a Bangla walkthrough video in public/videos/tools/<id>.mp4 (and a <id>.jpg poster).
const TOOL_VIDEOS = new Set(['image-resizer', 'image-compressor', 'image-format-converter', 'black-and-white-converter', 'color-tools', 'typography-tools', 'zip-extractor', 'adobe-stock-metadata-generator'])

// "How to use" text under a tool, rendered on the server so it is part of the page's HTML.
export default function ToolGuide({ id }: { id: string }) {
  const text = TOOL_GUIDES[id]
  const tool = TOOLS.find(t => t.id === id)
  if (!text || !tool) return null
  const guides = guidesForTool(id)
  return <section className="site-prose tool-guide" aria-labelledby={`guide-${id}`}>
    {TOOL_VIDEOS.has(id) && <figure className="tool-video" lang="bn">
      <h2 id={`video-${id}`}>ভিডিওতে দেখুন: কিভাবে কাজ করে</h2>
      <video controls preload="none" playsInline poster={`/videos/tools/${id}.jpg`} aria-labelledby={`video-${id}`} width={1280} height={720}>
        <source src={`/videos/tools/${id}.mp4`} type="video/mp4" />
      </video>
      <figcaption>ধাপে ধাপে বাংলায় দেখানো হয়েছে, এই পেজের আসল টুল দিয়েই।</figcaption>
    </figure>}
    <h2 id={`guide-${id}`}>About the {tool.name}</h2>
    {text.about.map((p, i) => <p key={i}>{p}</p>)}
    <h2>How to use it</h2>
    <ol>{text.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
    <h2>Tips</h2>
    <ul>{text.tips.map((s, i) => <li key={i}>{s}</li>)}</ul>
    <h2>Questions and answers</h2>
    <dl className="site-faq">{text.faq.map((f, i) => <div key={i}><dt>{f.q}</dt><dd>{f.a}</dd></div>)}</dl>
    {!!guides.length && <>
      <h2>Related guides</h2>
      <ul>{guides.map(g => <li key={g.slug}><Link href={`/guides/${g.slug}`}>{g.title}</Link></li>)}</ul>
    </>}
  </section>
}

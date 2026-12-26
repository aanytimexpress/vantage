import Link from 'next/link'
import { ChevronDown } from '@/components/icons/ChevronDown'
import { CircleHelp } from '@/components/icons/CircleHelp'
import { TOOL_GUIDES } from '@/lib/tool-guides'
import { guidesForTool } from '@/lib/guides'
import { TOOLS } from '@/lib/tools'

// Short silent videos that play by themselves on the page: files in, one click, results on the PC.
const DEMOS: Record<string, string> = { 'adobe-stock-metadata-generator': 'metadata-demo', 'image-resizer': 'image-resizer-demo', 'image-compressor': 'image-compressor-demo', 'image-format-converter': 'image-format-converter-demo', 'black-and-white-converter': 'black-and-white-converter-demo', 'zip-extractor': 'zip-extractor-demo' }

// Under every tool: the video, and the "how to use" text folded under Help & questions.
// The text is rendered on the server, so it is part of the page's HTML.
export default function ToolGuide({ id }: { id: string }) {
  const text = TOOL_GUIDES[id]
  const tool = TOOLS.find(t => t.id === id)
  if (!text || !tool) return null
  const guides = guidesForTool(id)
  const demo = DEMOS[id] && `/videos/tools/${DEMOS[id]}`
  const body = <section className="site-prose tool-guide" aria-labelledby={`guide-${id}`}>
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
  return <div className="md3-guide">
    {demo && <video autoPlay muted loop playsInline controls preload="metadata" poster={`${demo}.jpg`} aria-label={`How the ${tool.name} works`} width={1280} height={720}>
      <source src={`${demo}.mp4`} type="video/mp4" />
    </video>}
    <details className="md3-help"><summary><CircleHelp size={18} aria-hidden="true" /> Help &amp; questions <ChevronDown size={18} aria-hidden="true" /></summary>{body}</details>
  </div>
}

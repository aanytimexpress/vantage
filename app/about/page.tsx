import type { Metadata } from 'next'
import Link from 'next/link'
import { getSite } from '@/lib/site'
import '../legal.css'

export const metadata: Metadata = { title: 'About', description: 'Who makes BAPPI and what it is for.' }

export default async function Page() {
  const { developer } = await getSite()
  return <main className="home">
    <article className="legal">
      <h1>About</h1>
      <p className="legal-date">BAPPI</p>
      <p>BAPPI is a set of free tools and guides for designers and stock contributors, plus a simple way for our team to track work hours from Discord. Most tools run right in your browser, so your files stay on your computer.</p>
      <h2>What you will find here</h2>
      <ul>
        <li><Link href="/tools">Image and design tools</Link>: compress, resize and convert images, make them black and white, build colour palettes and type scales, and open ZIP files.</li>
        <li>The <Link href="/metadata">Adobe Stock Metadata Generator</Link>, which writes titles and keywords for design templates in batches.</li>
        <li><Link href="/guides">Guides</Link> on stock metadata, template submissions, image formats, compression, colour and typography.</li>
        <li>A <Link href="/portfolio">portfolio</Link> of stock images and our own <a href="/software-library?cat=scripts">scripts</a> and <a href="/software-library?cat=extensions">extensions</a>.</li>
      </ul>
      <h2>Why it exists</h2>
      <p>The tools started as helpers for our own daily work on design templates for stock sites. Every tool solves a job we had to do again and again, such as preparing previews, writing keywords or resizing large batches of images. We made them free so other designers can save the same time.</p>
      {developer.show && <div className="legal-dev">
        <img src={developer.photoUrl || '/developer.jpg'} alt={developer.name} />
        <div><strong>{developer.name}</strong>{developer.role && <span>{developer.role}</span>}</div>
      </div>}
      {developer.show && developer.bio.split(/\n+/).filter(Boolean).map((line, i) => <p key={i}>{line}</p>)}
      <h2>Contact</h2>
      <p>Write to us on the <Link href="/contact">contact page</Link>{developer.facebook || developer.youtube ? <>, or reach us on {developer.facebook && <a href={developer.facebook} target="_blank" rel="noopener noreferrer">Facebook</a>}{developer.facebook && developer.youtube && ' or '}{developer.youtube && <a href={developer.youtube} target="_blank" rel="noopener noreferrer">YouTube</a>}</> : null}.</p>
      <p><Link href="/privacy">Privacy policy</Link> · <Link href="/terms">Terms of use</Link> · <Link href="/contact">Contact</Link></p>
    </article>
  </main>
}

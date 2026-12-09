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
      <p>BAPPI is a set of free tools for designers and stock contributors, plus a simple way for our team to track work hours from Discord. Most tools run right in your browser, so your files stay on your computer.</p>
      {developer.show && <div className="legal-dev">
        <img src={developer.photoUrl || '/developer.jpg'} alt={developer.name} />
        <div><strong>{developer.name}</strong>{developer.role && <span>{developer.role}</span>}</div>
      </div>}
      {developer.show && developer.bio.split(/\n+/).filter(Boolean).map((line, i) => <p key={i}>{line}</p>)}
      <h2>Contact</h2>
      <p>{developer.facebook || developer.youtube ? <>Reach us on {developer.facebook && <a href={developer.facebook} target="_blank" rel="noopener noreferrer">Facebook</a>}{developer.facebook && developer.youtube && ' or '}{developer.youtube && <a href={developer.youtube} target="_blank" rel="noopener noreferrer">YouTube</a>}.</> : 'Contact details are coming soon.'}</p>
      <p><Link href="/privacy">Privacy policy</Link> · <Link href="/terms">Terms of use</Link></p>
    </article>
  </main>
}

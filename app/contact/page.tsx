import type { Metadata } from 'next'
import { pageMeta } from '@/lib/seo'
import Link from 'next/link'
import { getSite } from '@/lib/site'
import ContactForm from './ContactForm'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = pageMeta('/contact', 'How to reach BAPPI with questions, feedback, bug reports or ideas for new tools.')

export default async function Page() {
  const { developer } = await getSite()
  return <main className="home">
    <article className="site-prose" style={{ paddingTop: 56 }}>
      <h1>Contact</h1>
      <p className="site-lead">Questions, feedback, a bug in a tool or an idea for a new one? We read every message.</p>
      <p>Write to us with the form below and we will answer at the email address you give, usually within a few days. Please do not send passwords or other private details.</p>
      <ContactForm />
      {(developer.facebook || developer.youtube) && <>
        <h2>Other ways to reach us</h2>
        <ul>
          {developer.facebook && <li><a href={developer.facebook} target="_blank" rel="noopener noreferrer">Facebook</a></li>}
          {developer.youtube && <li><a href={developer.youtube} target="_blank" rel="noopener noreferrer">YouTube</a></li>}
        </ul>
      </>}
      <h2>About this site</h2>
      <p>BAPPI is run by {developer.name || 'Shahadat Hossain Bappi'}. Read more on the <Link href="/about">About</Link> page, or see our <Link href="/privacy">privacy policy</Link> and <Link href="/terms">terms of use</Link>.</p>
    </article>
  </main>
}

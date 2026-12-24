import type { Metadata } from 'next'
import Link from 'next/link'
import '../legal.css'

export const metadata: Metadata = { title: 'Terms of use', description: 'The rules for using BAPPI.' }

export default function Page() {
  return <main className="home">
    <article className="legal">
      <h1>Terms of use</h1>
      <p className="legal-date">Last updated: 14 December 2026</p>
      <p>By using BAPPI you agree to these terms.</p>
      <h2>Using the tools</h2>
      <ul>
        <li>The tools are free and provided as they are. We try to keep them working and accurate, but we can’t promise they are free of mistakes.</li>
        <li>Check results before you rely on them, for example AI-written keywords before you submit them to a stock site.</li>
        <li>Only upload files you have the right to use.</li>
      </ul>
      <h2>Your account</h2>
      <p>Keep your sign-in details safe. We may block accounts that misuse the site or try to harm it.</p>
      <h2>Scripts and extensions</h2>
      <p>Scripts and extensions belong to their makers. Paid apps link to their official pages; follow each app’s own license.</p>
      <h2>Ads</h2>
      <p>The site is free because it shows ads from Google AdSense. See the <Link href="/privacy">privacy policy</Link> for how ads use cookies.</p>
      <h2>Changes</h2>
      <p>We may update the site and these terms. The date at the top shows the latest version.</p>
      <p>Questions about these terms? Write to us through the <Link href="/contact">contact page</Link>.</p>
      <p><Link href="/privacy">Privacy policy</Link> · <Link href="/about">About</Link></p>
    </article>
  </main>
}

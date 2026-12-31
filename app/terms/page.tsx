import type { Metadata } from 'next'
import { pageMeta } from '@/lib/seo'
import Link from 'next/link'
import '../legal.css'

export const metadata: Metadata = pageMeta('/terms', 'The rules for using the free BAPPI tools, scripts, guides and accounts: what you may do, what we can and can’t promise, and how to reach us.')

export default function Page() {
  return <main className="home">
    <article className="legal">
      <h1>Terms of use</h1>
      <p className="legal-date">Last updated: 31 December 2026</p>
      <p>BAPPI (bappi.online) is a website with free tools, scripts and guides for designers and stock contributors, run by Shahadat Hossain Bappi. By using it you agree to these terms.</p>
      <h2>Using the tools</h2>
      <ul>
        <li>The tools are free and provided as they are. We try to keep them working and accurate, but we can’t promise they are free of mistakes.</li>
        <li>Check results before you rely on them, for example AI-written keywords before you submit them to a stock site.</li>
        <li>Only use files you have the right to use. What you make with the tools stays yours; we claim no rights to it.</li>
        <li>Keep a copy of your original files. We are not responsible for files that are lost or changed, or for a stock site turning a file down.</li>
        <li>Tools that use AI have a daily limit, so that everyone gets a turn.</li>
      </ul>
      <h2>Your account</h2>
      <p>Most of the site works without an account. Downloads and AI tools need a free one.</p>
      <ul>
        <li>Keep your sign-in details safe, and tell us if someone else has used your account.</li>
        <li>Don’t try to get around limits, copy the site with automatic tools, or send harmful files or messages.</li>
        <li>We may block accounts that misuse the site or try to harm it. You can ask us to delete your account at any time.</li>
      </ul>
      <h2>Scripts and extensions</h2>
      <p>Scripts and extensions belong to their makers. Paid apps link to their official pages; follow each app’s own license. You may use the free BAPPI scripts in your paid work. Please don’t sell them or publish them again as your own.</p>
      <h2>Guides and pictures</h2>
      <p>The guides are written from our own work and are meant as help, not as a promise of a result. Rules of stock sites change, so check the official page too. You may quote a short part with a link to the guide; please don’t copy whole guides.</p>
      <h2>Other companies</h2>
      <p>Adobe, Illustrator, InDesign, Photoshop, YouTube, Facebook and other names belong to their owners. BAPPI is not connected with them or approved by them.</p>
      <h2>Ads</h2>
      <p>The site is free because it shows ads from Google AdSense. See the <Link href="/privacy">privacy policy</Link> for how ads use cookies.</p>
      <h2>Changes</h2>
      <p>We may update the site and these terms. The date at the top shows the latest version.</p>
      <p>Questions about these terms? Write to us through the <Link href="/contact">contact page</Link>.</p>
      <p><Link href="/privacy">Privacy policy</Link> · <Link href="/about">About</Link></p>
    </article>
  </main>
}

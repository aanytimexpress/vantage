import Link from 'next/link'
import { getSite } from '@/lib/site'

// The footer on every page: the main sections, the legal pages and how to reach us.
export default async function SiteFooter() {
  const site = await getSite().catch(() => null)
  return <footer className="site-foot">
    <div className="site-foot-in">
      <div className="site-foot-brand">
        <strong className="site-foot-logo"><img src="/logo.png" alt="" width={30} height={30} />BAPPI</strong>
        <p>Free design tools and guides for designers and stock contributors. Most tools run in your browser, so your files stay on your computer.</p>
      </div>
      <nav aria-label="Site">
        <h4>Site</h4>
        <Link href="/tools">All tools</Link>
        <Link href="/guides">Guides</Link>
        <a href="/software-library?cat=scripts">Scripts</a>
        <Link href="/portfolio">Portfolio</Link>
      </nav>
      <nav aria-label="About">
        <h4>About</h4>
        <Link href="/about">About</Link>
        <Link href="/contact">Contact</Link>
        <Link href="/privacy">Privacy policy</Link>
        <Link href="/terms">Terms of use</Link>
      </nav>
    </div>
    <div className="site-foot-bottom"><span>© {new Date().getFullYear()} BAPPI</span>{site?.footerText && <span>{site.footerText}</span>}</div>
  </footer>
}

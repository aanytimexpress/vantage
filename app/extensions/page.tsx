import type { Metadata } from 'next'
import { pageMeta } from '@/lib/seo'
import Link from 'next/link'
import LibraryClient from '../software-library/LibraryClient'
import { libraryList } from '@/lib/library-page'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = pageMeta('/extensions', 'Chrome extensions we build and use ourselves, such as ReelFly, which keeps a video in a small floating window while you work. Added from the Chrome Web Store.')

export default async function Page() {
  return <>
    <LibraryClient cat="extensions" initial={await libraryList('extensions')} />
    <section className="site-prose">
      <h2>What you find here</h2>
      <p>These are browser extensions we made because we needed them at our own desks. <Link href="/software-library/reelfly-floating-video">ReelFly</Link> is the first one: it moves the video you are watching on YouTube or Facebook into a small window that stays on top of your other programs, so a tutorial can keep playing while you follow it in Illustrator or InDesign.</p>
      <h2>How to add one</h2>
      <ul>
        <li>Open the extension’s page here and read what it does and which sites it works on.</li>
        <li>Press the button to go to its Chrome Web Store page, then choose Add to Chrome. Chrome shows the permissions it asks for before anything is added.</li>
        <li>Pin it from the puzzle icon next to the address bar, so its button is always in reach.</li>
        <li>It also works in other browsers built on Chrome, such as Edge and Brave.</li>
      </ul>
      <h2>Safety and updates</h2>
      <p>The extensions are installed from the Chrome Web Store, never from a file on this site, so Chrome checks them and keeps them up to date by itself. You can remove one at any time by right-clicking its icon. What ReelFly saves and why is written in its <Link href="/reelfly/privacy">privacy policy</Link>.</p>
      <p>Looking for something for Illustrator instead? See the <Link href="/scripts">scripts</Link>. A question or an idea? <Link href="/contact">Write to us</Link>.</p>
    </section>
  </>
}

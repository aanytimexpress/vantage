import type { Metadata } from 'next'
import Link from 'next/link'
import LibraryClient from '../software-library/LibraryClient'
import { libraryList } from '@/lib/library-page'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Free Illustrator scripts for template designers', description: 'Free scripts we use ourselves to clean up Illustrator templates: whole-number font sizes, text box fixes, layer groups and a font report. For Windows.' }

export default async function Page() {
  return <>
    <LibraryClient cat="scripts" initial={await libraryList('scripts')} />
    <section className="site-prose">
      <h2>What these scripts are for</h2>
      <p>We make design templates for stock sites every day, and the last half hour of every file is the same small work: font sizes like 37.98 that should be 38, text boxes that cut off a line, layers without a clear structure. The scripts do those steps for you inside Illustrator, so you can spend the time on the design.</p>
      <h2>Before you run a script</h2>
      <ul>
        <li>Save the file first, and keep a copy of the original.</li>
        <li>Run it on one template, look at the result at 100 percent, and only then use it on the rest.</li>
        <li>Check the text once more after a font size or text box fix, because a line can wrap in a different place.</li>
      </ul>
      <h2>Good to know</h2>
      <p>Every script has its own page with the version, what changed, the system it needs and the steps to install it. Downloads are free and need a free account. When the template is ready, the <Link href="/file-review">File Review</Link> page checks it against the Adobe Stock template rules, and the guide on <Link href="/guides/illustrator-ait-settings-for-adobe-stock">Illustrator template settings</Link> explains the settings behind those rules.</p>
    </section>
  </>
}

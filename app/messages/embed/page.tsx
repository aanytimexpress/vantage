import type { Metadata } from 'next'
import { signedInId } from '@/lib/session'
import MessagesClient from '../MessagesClient'

// ALPHA 12 inside the chat popup that sits on every page (components/MessagesDock.tsx loads this in a frame).
// Same chat as /messages, without the site's header and footer.
export const metadata: Metadata = {
  title: 'ALPHA 12',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default async function Page() {
  return <div className="mx-embed-root">
    {/* hide the site's header, footer and popups that the root layout puts around every page */}
    <style>{'html,body{overflow:hidden;background:var(--bg)}body>*:not(.mx-embed-root):not(script){display:none!important}'}</style>
    <MessagesClient embed uid={await signedInId()} />
  </div>
}

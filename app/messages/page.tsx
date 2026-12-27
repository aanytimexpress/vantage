import type { Metadata } from 'next'
import { signedInId } from '@/lib/session'
import MessagesClient from './MessagesClient'

// Private, end-to-end encrypted chat for signed-in accounts (proxy.ts sends signed-out visitors to /login).
export const metadata: Metadata = {
  title: 'ALPHA 12',
  description: 'ALPHA 12: end-to-end encrypted chat on BAPPI.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default async function Page() {
  return <MessagesClient uid={await signedInId()} />
}

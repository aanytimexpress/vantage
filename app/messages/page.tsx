import type { Metadata } from 'next'
import { signedInId } from '@/lib/session'
import MessagesClient from './MessagesClient'
import ChatFrame from './ChatFrame'
import { CHAT_ORIGIN } from '@/lib/chat-origin'

// Private, end-to-end encrypted chat for signed-in accounts (proxy.ts sends signed-out visitors to /login).
export const metadata: Metadata = {
  title: 'ALPHA 12',
  description: 'ALPHA 12: end-to-end encrypted chat on BAPPI.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  if (CHAT_ORIGIN) {
    const c = (await searchParams).c
    return <ChatFrame conv={typeof c === 'string' && /^[0-9a-f-]{36}$/.test(c) ? c : ''} />
  }
  return <MessagesClient uid={await signedInId()} />
}

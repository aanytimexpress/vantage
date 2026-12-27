'use client'

import { usePathname } from 'next/navigation'

// Google AdSense (site verification and ads) on every page except Messages: decrypted chats are on that page, and no
// third-party script should run next to them. The header links to /messages with a full page load, so a script
// loaded on another page is never carried over into it.
export default function AdSenseScript() {
  const path = usePathname() ?? ''
  if (path === '/messages' || path.startsWith('/messages/')) return null
  return <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4909809298660485" crossOrigin="anonymous" />
}

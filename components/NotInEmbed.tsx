'use client'

import { usePathname } from 'next/navigation'

// The site's header, footer, popups and visit counter are left out of the chat frame (app/messages/embed), so the
// ALPHA 12 popup loads only the chat and opens faster.
export default function NotInEmbed({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? ''
  return path.startsWith('/messages/embed') ? null : <>{children}</>
}

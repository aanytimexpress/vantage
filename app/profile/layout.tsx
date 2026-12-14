import type { Metadata } from 'next'

// Team and account pages are not site content, so search engines leave them out.
export const metadata: Metadata = { title: 'My profile', robots: { index: false, follow: true } }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

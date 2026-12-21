import type { Metadata } from 'next'

// Team and account pages are not site content, so search engines leave them out.
export const metadata: Metadata = { title: 'Sign in', robots: { index: false, follow: true }, alternates: { canonical: '/login' } }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

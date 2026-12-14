import type { Metadata } from 'next'

// Team and account pages are not site content, so search engines leave them out.
export const metadata: Metadata = { title: 'Team hours', description: 'Monthly office hours for the team, read from Discord reports.', robots: { index: false, follow: true } }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

import type { Metadata } from 'next'
import '@/components/admin/admin-shell.css'

// Each person's own dashboard is not site content, so search engines leave it out.
export const metadata: Metadata = { title: 'My dashboard', robots: { index: false, follow: true } }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

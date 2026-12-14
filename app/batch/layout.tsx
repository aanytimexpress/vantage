import type { Metadata } from 'next'

// Batch is for approved accounts only, so search engines leave it out.
export const metadata: Metadata = { title: 'Batch: Adobe Stock Template CSV', description: 'Fill the Adobe Stock templates metadata form from your templates folder and download a CSV. Approved accounts only.', robots: { index: false, follow: true } }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

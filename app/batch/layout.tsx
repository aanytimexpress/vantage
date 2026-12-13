import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Batch: Adobe Stock Template CSV', description: 'Fill the Adobe Stock templates metadata form from your templates folder and download a CSV. Approved accounts only.' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

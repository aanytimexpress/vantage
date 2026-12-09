import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'All tools', description: 'Free image, design, file and stock contributor tools that run in your browser.' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

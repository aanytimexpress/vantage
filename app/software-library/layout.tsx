import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Software Library', description: 'Useful apps, plugins and utilities for designers.' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

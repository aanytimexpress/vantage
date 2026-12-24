import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Scripts and extensions', description: 'Free scripts and browser extensions for designers.' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

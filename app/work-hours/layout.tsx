import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Team hours', description: 'Monthly office hours for the team, read from Discord reports.' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

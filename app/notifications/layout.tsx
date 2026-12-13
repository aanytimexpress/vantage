import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Notifications', description: 'What is new on bappi.online.' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

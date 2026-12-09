import type { Metadata } from 'next'
import { toolMeta } from '@/lib/page-meta'

export const metadata: Metadata = toolMeta('black-and-white-converter')

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

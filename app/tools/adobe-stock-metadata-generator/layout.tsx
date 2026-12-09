import type { Metadata } from 'next'
import { toolMeta } from '@/lib/page-meta'

export const metadata: Metadata = toolMeta('adobe-stock-metadata-generator')

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

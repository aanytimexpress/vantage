import type { Metadata } from 'next'
import { toolMeta } from '@/lib/page-meta'

export const metadata: Metadata = toolMeta('zip-extractor')

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

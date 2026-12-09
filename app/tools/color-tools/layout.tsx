import type { Metadata } from 'next'
import { toolMeta } from '@/lib/page-meta'

export const metadata: Metadata = toolMeta('color-tools')

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}

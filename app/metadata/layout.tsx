import type { Metadata } from 'next'
import { toolPageMeta } from '@/lib/page-meta'
import ToolGuide from '@/components/ToolGuide'

export const metadata: Metadata = toolPageMeta('adobe-stock-metadata-generator')

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}<ToolGuide id="adobe-stock-metadata-generator" /></>
}

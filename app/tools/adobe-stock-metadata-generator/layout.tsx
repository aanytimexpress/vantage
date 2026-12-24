import type { Metadata } from 'next'
import { toolMeta } from '@/lib/page-meta'
import ToolGuide from '@/components/ToolGuide'

export const metadata: Metadata = toolMeta('adobe-stock-metadata-generator')

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}<ToolGuide id="adobe-stock-metadata-generator" demo="/videos/tools/metadata-demo" /></>
}

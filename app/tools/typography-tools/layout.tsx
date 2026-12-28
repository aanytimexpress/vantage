import type { Metadata } from 'next'
import StructuredData from '@/components/StructuredData'
import { toolPageMeta } from '@/lib/page-meta'
import { toolData } from '@/lib/structured-data'
import ToolGuide from '@/components/ToolGuide'

export const metadata: Metadata = toolPageMeta('typography-tools')

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}<ToolGuide id="typography-tools" /><StructuredData data={toolData('typography-tools')} /></>
}

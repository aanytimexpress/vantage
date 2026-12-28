import type { Metadata } from 'next'
import StructuredData from '@/components/StructuredData'
import { toolPageMeta } from '@/lib/page-meta'
import { toolData } from '@/lib/structured-data'
import ToolGuide from '@/components/ToolGuide'

export const metadata: Metadata = toolPageMeta('black-and-white-converter')

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}<ToolGuide id="black-and-white-converter" /><StructuredData data={toolData('black-and-white-converter')} /></>
}

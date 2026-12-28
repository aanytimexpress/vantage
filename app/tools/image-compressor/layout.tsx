import type { Metadata } from 'next'
import StructuredData from '@/components/StructuredData'
import { toolPageMeta } from '@/lib/page-meta'
import { toolData } from '@/lib/structured-data'
import ToolGuide from '@/components/ToolGuide'

export const metadata: Metadata = toolPageMeta('image-compressor')

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}<ToolGuide id="image-compressor" /><StructuredData data={toolData('image-compressor')} /></>
}

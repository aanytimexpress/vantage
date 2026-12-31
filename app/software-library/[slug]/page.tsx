import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import StructuredData from '@/components/StructuredData'
import { softwareData } from '@/lib/structured-data'
import { pageMeta } from '@/lib/seo'
import DetailsClient, { type DetailsData } from './DetailsClient'
import { GET as readSoftware } from '@/app/api/software/[slug]/route'

export const dynamic = 'force-dynamic'

async function load(slug: string): Promise<DetailsData | null> {
  try {
    const res = await readSoftware(new Request(`https://bappi.online/api/software/${encodeURIComponent(slug)}`), { params: Promise.resolve({ slug }) })
    return res.ok ? await res.json() : null
  } catch { return null }
}

// The name alone ("SCRIPT_BAPPI_V5_PREMIUM") says little in a search result, so what it is goes with it.
const titleOf = (d: DetailsData) => d.category?.slug === 'scripts' ? `${d.item.name.replace(/_/g, ' ')}: script for Adobe Illustrator` : d.category?.slug === 'extensions' ? `${d.item.name.replace(/\s+[–-]\s+/, ': ')} (Chrome extension)` : d.item.name

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const data = await load((await params).slug)
  return data ? pageMeta(`/software-library/${data.item.slug}`, data.item.shortDesc || data.item.name, { title: titleOf(data), image: '/opengraph-image' }) : { title: 'Software', robots: { index: false } }
}

// Rendered on the server with the software's details in the HTML, then the browser takes over.
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const data = await load((await params).slug)
  if (!data) notFound()
  return <><DetailsClient initial={data} /><StructuredData data={softwareData(data.item, data.category?.slug)} /></>
}

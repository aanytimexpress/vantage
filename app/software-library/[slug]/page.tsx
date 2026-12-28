import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import DetailsClient, { type DetailsData } from './DetailsClient'
import { GET as readSoftware } from '@/app/api/software/[slug]/route'

export const dynamic = 'force-dynamic'

async function load(slug: string): Promise<DetailsData | null> {
  try {
    const res = await readSoftware(new Request(`https://bappi.online/api/software/${encodeURIComponent(slug)}`), { params: Promise.resolve({ slug }) })
    return res.ok ? await res.json() : null
  } catch { return null }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const data = await load((await params).slug)
  return data ? { title: data.item.name, description: data.item.shortDesc || undefined } : { title: 'Software', robots: { index: false } }
}

// Rendered on the server with the software's details in the HTML, then the browser takes over.
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const data = await load((await params).slug)
  if (!data) notFound()
  return <DetailsClient initial={data} />
}

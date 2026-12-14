import LibraryClient from './LibraryClient'
import { softwareFirstPage } from '@/lib/software-public'

export const dynamic = 'force-dynamic'

// The plain library address is rendered on the server with its first page of software in the HTML.
// Filtered addresses (?cat=scripts and so on) load in the browser.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const initial = Object.keys(params).length ? null : await softwareFirstPage()
  return <LibraryClient initial={initial} />
}

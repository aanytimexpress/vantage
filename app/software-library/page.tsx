import { redirect } from 'next/navigation'
import LibraryClient from './LibraryClient'

export const dynamic = 'force-dynamic'

// Two lists live here, each with its own tab in the menu: ?cat=scripts and ?cat=extensions. There is no general
// software list any more, so every other address goes to Scripts.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { cat } = await searchParams
  if (cat !== 'scripts' && cat !== 'extensions') redirect('/software-library?cat=scripts')
  return <LibraryClient />
}

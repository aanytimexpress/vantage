import type { Metadata } from 'next'
import LibraryClient from '../software-library/LibraryClient'
import { libraryList } from '@/lib/library-page'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Chrome extensions', description: 'Browser extensions made by BAPPI. Add them to Chrome from the Chrome Web Store.' }

export default async function Page() { return <LibraryClient cat="extensions" initial={await libraryList('extensions')} /> }

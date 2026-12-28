import { GET as readLibrary } from '@/app/api/software/route'
import type { LibraryData } from '@/app/software-library/LibraryClient'

// The first page of Scripts or Extensions, read on the server so the list is in the page's HTML.
export async function libraryList(cat: 'scripts' | 'extensions'): Promise<LibraryData | null> {
  try { const r = await readLibrary(new Request(`https://bappi.online/api/software?cat=${cat}`)); return r.ok ? await r.json() : null } catch { return null }
}

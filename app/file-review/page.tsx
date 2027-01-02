import type { Metadata } from 'next'
import { pageMeta } from '@/lib/seo'
import FileReviewClient from './FileReviewClient'

// Everyone can open this page and see what it checks. Running checks is for the super admin, or for every signed-in
// account once the super admin turns that on (the page asks /api/file-review/settings).
export const metadata: Metadata = pageMeta('/file-review', 'Check Adobe Stock design templates (AIT, INDT, thumbnail and preview) against Adobe Stock’s template rules before you upload.')

export default function Page() {
  return <FileReviewClient />
}

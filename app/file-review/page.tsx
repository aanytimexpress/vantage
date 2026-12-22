import type { Metadata } from 'next'
import FileReviewClient from './FileReviewClient'

// Everyone can open this page and see what it checks. Running checks is for the super admin, or for every signed-in
// account once the super admin turns that on (the page asks /api/file-review/settings).
export const metadata: Metadata = {
  title: 'File review for Adobe Stock templates',
  description: 'Check Adobe Stock design templates (PSDT, AIT, INDT, thumbnail and preview) against Adobe Stock’s template rules before you upload.',
  robots: { index: false, follow: false },
}

export default function Page() {
  return <FileReviewClient />
}

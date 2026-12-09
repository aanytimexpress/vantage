import type { Metadata } from 'next'
import { getSite } from '@/lib/site'
import Gallery from './gallery'
import { PHOTOS, THEMES } from './photos'
import './portfolio.css'

export const metadata: Metadata = {
  title: 'Portfolio',
  description: 'A portfolio of 100 stock images: landscapes, ocean, travel, food, animals, seasons and everyday life.',
}

export default async function Page() {
  const { developer } = await getSite()
  return <main className="pf">
    <header className="pf-hero">
      <p className="pf-kicker">Portfolio</p>
      <h1>{developer.name ? <>Stock images by <span>{developer.name}</span></> : <>Stock image <span>portfolio</span></>}</h1>
      <p className="pf-lead">A collection of {PHOTOS.length} images made for Adobe Stock, from quiet landscapes and travel scenes to food, animals and the seasons. Click any image to see it larger.</p>
      <dl className="pf-stats">
        <div><dd>{PHOTOS.length}</dd><dt>images</dt></div>
        <div><dd>{THEMES.length - 1}</dd><dt>themes</dt></div>
      </dl>
    </header>
    <Gallery />
  </main>
}

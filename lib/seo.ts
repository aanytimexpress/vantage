import type { Metadata } from 'next'
import { GUIDES } from './guides'
import { TOOLS } from './tools'

// Titles for search results and share pictures. A search result cuts a title after about 60 characters, so each one
// starts with the words people type. The heading on the page itself can be longer.
export const PAGE_TITLES: Record<string, string> = {
  '/': 'BAPPI – Free Adobe Stock and design tools for designers',
  '/tools': 'Free tools for designers and stock contributors | BAPPI',
  '/metadata': 'Free Adobe Stock title and keyword generator | BAPPI',
  '/file-review': 'Adobe Stock template checker: File Review | BAPPI',
  '/scripts': 'Free Illustrator scripts for template designers | BAPPI',
  '/extensions': 'Chrome extensions made by BAPPI',
  '/guides': 'Adobe Stock and graphic design guides | BAPPI',
  '/about': 'About BAPPI: who makes the tools and guides',
  '/about-me': 'Shahadat Hossain Bappi, senior graphic designer | BAPPI',
  '/privacy': 'Privacy policy | BAPPI',
  '/terms': 'Terms of use | BAPPI',
  '/contact': 'Contact BAPPI: questions, bugs and ideas',
  '/tools/image-resizer': 'Resize many images at once, free online | BAPPI',
  '/tools/image-compressor': 'Compress JPG, PNG and WebP images in bulk | BAPPI',
  '/tools/image-format-converter': 'JPG, PNG and WebP converter for many images | BAPPI',
  '/tools/typography-tools': 'Type scale calculator and font pairing helper | BAPPI',
  '/tools/black-and-white-converter': 'Convert many photos to black and white at once | BAPPI',
  '/tools/zip-extractor': 'Open ZIP files in your browser | BAPPI',
}
const GUIDE_TITLES: Record<string, string> = {
  'adobe-stock-titles-and-keywords': 'Adobe Stock titles and keywords: how to write them',
  'adobe-stock-template-submission-checklist': 'Adobe Stock template submission checklist',
  'jpg-png-webp-which-format': 'JPG vs PNG vs WebP: which image format to use',
  'compress-images-without-losing-quality': 'How to compress images without losing quality',
  'build-a-color-palette': 'How to build a colour palette for a design',
  'type-scale-and-font-pairing': 'Type scale and font pairing for readable designs',
  'black-and-white-conversion-tips': 'How to convert colour photos to black and white',
  'rgb-vs-cmyk': 'RGB vs CMYK: which to use for screen and print',
  'bleed-trim-and-safe-area': 'Bleed, trim and safe area in print files',
  'dpi-ppi-and-image-resolution': 'DPI vs PPI: how many pixels you need to print',
  'vector-vs-raster': 'Vector vs raster: which image type to use',
  'colour-contrast-and-readable-text': 'Colour contrast and readable text: simple rules',
  'layout-grids-and-alignment': 'Layout grids and alignment in graphic design',
  'editable-templates-in-illustrator': 'How to make editable templates in Illustrator',
  'why-stock-files-get-rejected': 'Why stock files get rejected and how to avoid it',
  'adobe-stock-thumbnail-and-preview-sizes': 'Adobe Stock template thumbnail and preview sizes',
  'illustrator-ait-settings-for-adobe-stock': 'Illustrator .ait template settings for Adobe Stock',
  'indesign-indt-template-check': 'InDesign .indt template check for Adobe Stock',
}

// The share picture of a page is /og/<card>; the card's name is its address with "." for "/".
const cardOf = (path: string) => path === '/' ? 'home' : path.slice(1).replace(/\//g, '.')
export type Card = { kicker: string; title: string }
export function cardText(card: string): Card | null {
  const path = card === 'home' ? '/' : `/${card.replace(/\./g, '/')}`
  const guide = path.startsWith('/guides/') && GUIDES.find(g => `/guides/${g.slug}` === path)
  if (guide) return { kicker: 'Guide', title: GUIDE_TITLES[guide.slug] ?? guide.title }
  const title = PAGE_TITLES[path]?.replace(/ \| BAPPI$|^BAPPI – /g, '')
  if (!title) return null
  const tool = TOOLS.some(t => t.route === path) || path === '/file-review'
  return { kicker: tool ? 'Free tool' : path === '/scripts' ? 'Scripts' : path === '/' ? 'For designers and stock contributors' : 'BAPPI', title }
}

/** Title, description and the preview shown when the page is shared on Facebook, WhatsApp, LinkedIn or X. */
export function pageMeta(path: string, description: string, more: { image?: string; type?: 'website' | 'article' | 'profile'; published?: string; modified?: string; title?: string } = {}): Metadata {
  const guide = path.startsWith('/guides/') ? path.slice(8) : ''
  const short = more.title ?? (guide ? GUIDE_TITLES[guide] ?? GUIDES.find(g => g.slug === guide)?.title : PAGE_TITLES[path]?.replace(/ \| BAPPI$/, '')) ?? 'BAPPI'
  const images = [{ url: more.image ?? `/og/${cardOf(path)}`, ...(more.image ? {} : { width: 1200, height: 630 }), alt: short }]
  return {
    title: { absolute: guide ? `${short} | BAPPI` : more.title ?? PAGE_TITLES[path] ?? short }, description,
    alternates: { canonical: path },
    openGraph: { siteName: 'BAPPI', locale: 'en_US', title: short, description, url: path, images, ...(more.type === 'article' ? { type: 'article', publishedTime: more.published, modifiedTime: more.modified, authors: ['https://bappi.online/about-me'] } : { type: 'website' }) },
    twitter: { card: 'summary_large_image', title: short, description, images: images.map(i => i.url) },
  }
}

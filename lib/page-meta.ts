import type { Metadata } from 'next'
import { pageMeta } from './seo'
import { TOOLS } from './tools'

// Page titles and descriptions for the browser tab, search engines and link previews.
// Titles and share pictures are in lib/seo.ts.

// What a search result says under the title: what the page does, for whom, and what makes it useful.
const DESCRIPTIONS: Record<string, string> = {
  'adobe-stock-metadata-generator': 'Add a folder of templates and get an Adobe Stock title and up to 40 ordered keywords for each one, saved into your files. Works with .ait, .indt and .psdt. Free account.',
  'image-resizer': 'Resize a whole folder of JPG, PNG and WebP images to one width, height or percentage and download them as a ZIP. Free, and your images never leave your browser.',
  'image-compressor': 'Make JPG, PNG and WebP images smaller in one batch, with a quality slider and the saved size for every file. Free, and nothing is uploaded.',
  'image-format-converter': 'Turn many images into JPG, PNG or WebP at once and download them together. Free, works in your browser, and your files are not uploaded.',
  'typography-tools': 'Work out heading and body sizes from a type scale, preview font pairings on real text and copy the CSS. Free, with tips on when to use each scale.',
  'black-and-white-converter': 'Turn up to 300 colour photos into black and white in one go and download a single ZIP. Free, and the photos stay in your browser.',
}
export const toolPageMeta = (id: string): Metadata => {
  const tool = TOOLS.find(t => t.id === id)
  return tool ? pageMeta(tool.route, DESCRIPTIONS[id] ?? tool.description) : {}
}

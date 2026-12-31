import type { Metadata } from 'next'
import { TOOLS } from './tools'

// Page titles and descriptions for the browser tab, search engines and link previews.
// Tool pages take their name and description from the tool registry.
export function toolMeta(id: string): Metadata {
  const tool = TOOLS.find(t => t.id === id)
  return tool ? { title: tool.name, description: tool.description } : {}
}

// Search titles for the tools under /tools: what the tool does, in the words people search for.
const TITLES: Record<string, string> = {
  'image-resizer': 'Resize many images at once, free, in your browser',
  'image-compressor': 'Compress JPG, PNG and WebP images, free, in your browser',
  'image-format-converter': 'Convert images between JPG, PNG and WebP in one batch',
  'typography-tools': 'Type scale calculator and font pairing helper',
  'zip-extractor': 'Open ZIP files in your browser',
  'black-and-white-converter': 'Batch black and white converter for JPG, PNG and WebP',
}
// What a search result says under the title: what the page does, for whom, and what makes it useful.
const DESCRIPTIONS: Record<string, string> = {
  'image-resizer': 'Resize a whole folder of JPG, PNG and WebP images to one width, height or percentage and download them as a ZIP. Free, and your images never leave your browser.',
  'image-compressor': 'Make JPG, PNG and WebP images smaller in one batch, with a quality slider and the saved size for every file. Free, and nothing is uploaded.',
  'image-format-converter': 'Turn many images into JPG, PNG or WebP at once and download them together. Free, works in your browser, and your files are not uploaded.',
  'typography-tools': 'Work out heading and body sizes from a type scale, preview font pairings on real text and copy the CSS. Free, with tips on when to use each scale.',
  'black-and-white-converter': 'Turn up to 300 colour photos into black and white in one go and download a single ZIP. Free, and the photos stay in your browser.',
}
export const toolPageMeta = (id: string): Metadata => ({ ...toolMeta(id), ...(DESCRIPTIONS[id] ? { description: DESCRIPTIONS[id] } : {}), ...(TITLES[id] ? { title: { absolute: `${TITLES[id]} | BAPPI` } } : {}) })

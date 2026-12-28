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
export const toolPageMeta = (id: string): Metadata => ({ ...toolMeta(id), ...(TITLES[id] ? { title: { absolute: `${TITLES[id]} | BAPPI` } } : {}) })

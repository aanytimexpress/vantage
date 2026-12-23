import type { Group } from './rules'

// A box in the pixels of the image it belongs to (a page render, the thumbnail or the preview).
export type Box = { x: number; y: number; w: number; h: number }
export type Target = { kind: 'thumb' | 'preview' | 'page'; page?: number }
export type Mark = Target & { box: Box; whole?: boolean } // whole: the issue is about the whole picture or page

export type Level = 'fail' | 'warn' | 'info'
export type Issue = {
  id: string
  group: Group
  level: Level
  title: string
  detail?: string
  marks?: Mark[]
  // A word, font or brand the super admin can approve from the issue (spelling, unknown font).
  approve?: { kind: 'word' | 'font'; value: string }
}

export type JpegFacts = {
  ok: boolean
  width: number
  height: number
  components: number // 1 gray, 3 RGB (YCbCr), 4 CMYK
  ppi: number | null
  progressive: boolean
}

export type Word = { text: string; box: Box; confidence: number }

export type ImageFacts = JpegFacts & {
  name: string
  url: string // object URL for display
  words: Word[] // read from the image (OCR)
  hash: string | null // 64-bit dHash, hex
  logos: { name: string; box: Box }[]
  ocrFailed?: boolean
}

export type TextRun = { page: number; box: Box | null; text: string; font: string; hidden?: boolean; layer?: string }
export type FontUse = { name: string; boxes: { page: number; box: Box }[] }
export type PlacedImage = { page: number; box: Box | null; ppi: number; name: string; linked?: boolean; hidden?: boolean; layer?: string; outside?: 'partly' | 'fully'; width?: number; height?: number }
export type Page = { index: number; url: string; urlAll?: string; width: number; height: number; label: string; widthMm?: number; heightMm?: number; widthPx?: number; heightPx?: number }

export type DocFacts = {
  source: 'psd' | 'pdf' | 'xmp'
  colorMode: 'RGB' | 'CMYK' | 'Gray' | 'Other' | null
  docPpi: number | null
  pages: Page[]
  pageCount: number
  sizes: { label: string; wMm?: number; hMm?: number; wPx?: number; hPx?: number }[]
  texts: TextRun[]
  noPdfContent?: boolean // Illustrator: saved without "Create PDF Compatible File" (only a placeholder page inside)
  indtImages?: { name: string; linked: boolean; width?: number; height?: number; color?: 'RGB' | 'CMYK' | 'Gray'; ppi?: number }[] // InDesign: images read from the file itself
  missingFonts?: string[] // InDesign: font styles that were not installed when the file was saved
  fonts: FontUse[]
  images: PlacedImage[]
  links: string[] // linked (not embedded) files
  spotSwatches: string[]
  swatchModeMismatch: string[]
  outside: { page: number; box: Box; layer: string }[]
  nestedSmart: { page: number; box: Box | null; layer: string }[]
  creator: string | null
  logos?: { page: number; name: string; box: Box; source?: string }[]
  // Pictures of images that can't be seen on the drawn page (hidden layers, outside the artboard), for the logo check.
  objectImages?: { name: string; url: string; page: number; box: Box | null; why: 'hidden' | 'outside' }[]
  hiddenLayers?: string[] // layers switched off (Illustrator layers, PDF layers)
  unusedImages?: { width: number; height: number; color: string }[] // embedded in the file but not drawn on any page
  imageColors?: { RGB: number; CMYK: number; Gray: number; Spot: number; Other: number } // embedded images by color mode
  artSpots?: string[] // spot colors used in the artwork itself
  aiRasters?: { layer: string; hidden: boolean; width: number; height: number; ppi: number | null }[] // from Illustrator's own data
  note?: string // why the file could only be read in part
}

export type TemplateFacts = {
  key: string // ZIP or folder name
  kind: 'zip' | 'folder'
  entries: string[] // file names in the package (top level)
  extras: string[] // files that should not be there
  template: { name: string; ext: string; bytes: number; app: string | null } | null
  templateCount: number
  thumb: ImageFacts | null
  preview: ImageFacts | null
  doc: DocFacts | null
  pdfCompanion: boolean // an extra PDF export was given for an InDesign file
  svgOnly?: boolean // a single SVG checked on its own (no package, Thumbnail or Preview)
  notice?: string // the main file was not checked, and why (Photoshop review switched off)
  error?: string
}

export type Options = {
  output: 'print' | 'screen'
  category: string
}

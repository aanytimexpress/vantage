import type { DocFacts, ImageFacts, TemplateFacts } from './types'
import { readJpeg } from './jpeg'
import { readXmp } from './xmp'
import { bitmapFrom, dHash, displayUrl, readWords } from './image'
import { PSD_NOTICE, PSD_REVIEW } from './rules'
import { PREVIEW, TEMPLATE_EXT, THUMB, WRONG_EXT } from './rules'

// One template to review: a ZIP, or a folder (as the designer has it before zipping), plus an optional PDF export
// of an InDesign file dropped next to it.
export type SourceFile = { path: string; blob: Blob }
export type Source = { key: string; kind: 'zip' | 'folder'; files: SourceFile[]; companion?: Blob }

const base = (p: string) => p.split('/').pop() ?? p
const junk = (p: string) => p.startsWith('__MACOSX/') || /(^|\/)\.DS_Store$/.test(p) || /(^|\/)Thumbs\.db$/i.test(p) || /(^|\/)desktop\.ini$/i.test(p)

export async function zipSource(file: File): Promise<Source> {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(file)
  const files: SourceFile[] = []
  const tasks: Promise<void>[] = []
  zip.forEach((path, item) => {
    if (item.dir) return
    tasks.push(item.async('blob').then(blob => { files.push({ path, blob }) }))
  })
  await Promise.all(tasks)
  return { key: file.name, kind: 'zip', files }
}

async function image(blob: Blob, name: string, steps: (s: string) => void): Promise<ImageFacts> {
  const bytes = new Uint8Array(await blob.slice(0, 4 * 1024 * 1024).arrayBuffer())
  const head = readJpeg(bytes)
  const facts: ImageFacts = { ...head, name, url: URL.createObjectURL(blob), words: [], hash: null, logos: [] }
  const bmp = await bitmapFrom(blob)
  if (bmp) {
    if (!head.ok) { facts.width = bmp.width; facts.height = bmp.height }
    URL.revokeObjectURL(facts.url)
    facts.url = (await displayUrl(bmp, 1600)).url
    facts.hash = dHash(bmp)
    steps(`Reading text on ${name}`)
    const words = await readWords(bmp)
    facts.words = words ?? []
    facts.ocrFailed = words === null
    bmp.close()
  }
  return facts
}

export async function readSource(src: Source, steps: (s: string) => void = () => {}): Promise<TemplateFacts> {
  const list = src.files.filter(f => !f.path.endsWith('/'))
  const entries = list.map(f => f.path)
  const facts: TemplateFacts = { key: src.key, kind: src.kind, entries, extras: [], template: null, templateCount: 0, thumb: null, preview: null, doc: null, pdfCompanion: false }
  // The three files Adobe expects, at the top of the ZIP (a ZIP of a folder puts them one folder down, which Adobe also refuses).
  const top = list.filter(f => !f.path.includes('/'))
  const thumb = top.find(f => f.path === THUMB.name) ?? top.find(f => f.path.toLowerCase() === THUMB.name.toLowerCase()) ?? top.find(f => /^thumb(nail)?[ _-]?1?\.(jpe?g|png|webp)$/i.test(f.path))
  const preview = top.find(f => f.path === PREVIEW.name) ?? top.find(f => f.path.toLowerCase() === PREVIEW.name.toLowerCase()) ?? top.find(f => /^preview[ _-]?1?\.(jpe?g|png|webp)$/i.test(f.path))
  const templates = top.filter(f => TEMPLATE_EXT.test(f.path) || WRONG_EXT.test(f.path) && !/\.pdf$/i.test(f.path))
  // A folder may hold the InDesign PDF export next to the template; it is used for the check and does not go in the ZIP.
  const companion = src.companion ?? (src.kind === 'folder' ? top.find(f => /\.pdf$/i.test(f.path))?.blob : undefined)
  facts.templateCount = templates.length
  const keep = new Set([thumb, preview, templates[0]].filter(Boolean))
  facts.extras = list.filter(f => !keep.has(f) && !(src.kind === 'folder' && /\.pdf$/i.test(f.path) && !f.path.includes('/'))).map(f => f.path)
  // In a folder, system junk files are not the designer's mistake: they only matter in the ZIP.
  if (src.kind === 'folder') facts.extras = facts.extras.filter(p => !junk(p))

  if (thumb) { steps('Checking Thumbnail.jpg'); facts.thumb = await image(thumb.blob, base(thumb.path), steps) }
  if (preview) { steps('Checking Preview1.jpg'); facts.preview = await image(preview.blob, base(preview.path), steps) }

  const t = templates[0]
  if (t) {
    const name = base(t.path)
    const ext = name.split('.').pop()?.toLowerCase() ?? ''
    facts.template = { name, ext, bytes: t.blob.size, app: null }
    facts.svgOnly = ext === 'svg' && !thumb && !preview && list.length <= 2
    if (t.blob.size > 700 * 1024 * 1024) { facts.error = 'The template file is too big to open in the browser.'; return facts }
    try {
      steps(`Opening ${name}`)
      const bytes = new Uint8Array(await t.blob.arrayBuffer())
      const xmp = readXmp(bytes.subarray(0, Math.min(bytes.length, 32 * 1024 * 1024)))
      facts.template.app = xmp.creator
      let doc: DocFacts | null = null
      if (/^(psdt|psd|psb)$/.test(ext)) {
        if (!PSD_REVIEW) { facts.notice = PSD_NOTICE; return facts }
        const { readPhotoshop } = await import('./psd')
        doc = await readPhotoshop(bytes, steps)
      } else if (/^(ait|ai)$/.test(ext)) {
        const { readPdfDoc, isPdf } = await import('./pdf')
        if (isPdf(bytes)) {
          try {
            doc = await readPdfDoc(bytes, { onStep: steps })
            // Saved without "Create PDF Compatible File": the PDF part is only Illustrator's white placeholder page
            // ("This is an Adobe® Illustrator® File that was saved without PDF Content..."). Its text is not the
            // design's, so it is not checked for brands and trademark signs.
            const all = doc.texts.map(r => r.text).join(' ').replace(/\s+/g, ' ')
            if (/saved without PDF Content|Create PDF Compatible File/i.test(all)) {
              doc = xmpDoc('Saved without "Create PDF Compatible File": the file holds only Illustrator’s white placeholder page, so the artboards could not be drawn. Fonts and swatches were read from the file information.')
              doc.noPdfContent = true
            } else await addScan(doc, bytes, steps)
          }
          catch (e) { doc = xmpDoc(`The artboards could not be drawn (${e instanceof Error ? e.message : String(e)}). Fonts and swatches were read from the file information.`) }
        } else { doc = xmpDoc('Saved without "Create PDF Compatible File", so the artboards could not be drawn. Fonts were read from the file information.'); doc.noPdfContent = true }
      } else if (ext === 'svg') {
        const { readSvgDoc } = await import('./svg')
        try { doc = await readSvgDoc(t.blob, steps) }
        catch (e) { doc = xmpDoc(e instanceof Error ? e.message : 'This SVG could not be read.') }
      } else if (/^(indt|indd)$/.test(ext)) {
        if (companion) {
          const { readPdfDoc, isPdf } = await import('./pdf')
          const pdf = new Uint8Array(await companion.arrayBuffer())
          if (isPdf(pdf)) {
            try { doc = await readPdfDoc(pdf, { onStep: steps }); facts.pdfCompanion = true; await addScan(doc, pdf, steps) }
            catch (e) { doc = xmpDoc(`The PDF export could not be read (${e instanceof Error ? e.message : String(e)}).`) }
          }
        }
        if (!doc) {
          // No PDF export: the stories are read from the INDT itself, so spelling, brand names, trademark signs and
          // years are still checked (without red marks, since the pages can't be drawn).
          const { indtStories } = await import('./indt')
          steps(`Reading the text in ${base(t.path)}`)
          const stories = (() => { try { return indtStories(bytes) } catch { return [] } })()
          doc = xmpDoc(stories.length
            ? `InDesign pages can’t be drawn in the browser, so problems are listed without red marks. The text (${stories.length} text frames) was read from the INDT itself; fonts, links and page count from the file information. Add a PDF export (File > Export > Adobe PDF) next to the INDT to get red marks on the pages.`
            : 'InDesign files can’t be drawn in the browser. Add a PDF export (File > Export > Adobe PDF) next to the INDT to get red marks on the pages. Fonts, links and page count were read from the file information.')
          doc.texts = stories.map(text => ({ page: 0, box: null, text, font: '' }))
        }
        try { const { indtMissingFonts } = await import('./indt'); doc.missingFonts = indtMissingFonts(bytes) } catch { /* best effort */ }
        // Images from the INDT itself: links (Adobe wants every image embedded) and embedded images with their colour mode.
        if (!facts.pdfCompanion) try {
          const { indtImages } = await import('./indt')
          const found = indtImages(bytes)
          doc.indtImages = found
          for (const im of found.filter(x => x.linked)) {
            if (!doc.links.some(l => l.toLowerCase() === im.name.toLowerCase())) doc.links.push(im.name)
            if (im.ppi) doc.images.push({ page: 0, box: null, ppi: im.ppi, name: im.name, linked: true })
          }
          const emb = found.filter(x => !x.linked)
          if (emb.length) doc.imageColors = { RGB: emb.filter(x => x.color === 'RGB').length, CMYK: emb.filter(x => x.color === 'CMYK').length, Gray: emb.filter(x => x.color === 'Gray').length, Spot: 0, Other: 0 }
        } catch { /* best effort */ }
        if (facts.pdfCompanion) doc.note = 'Pages, text and images were read from the PDF export next to the INDT. Fonts, links and page count also come from the INDT itself.'
      }
      if (doc) {
        // Fonts listed in the file information include hidden and unused layers.
        for (const fo of xmp.fonts) {
          const n = fo.name || fo.family
          if (!doc.fonts.some(x => x.name === n || x.name.replace(/[\s-]/g, '') === n.replace(/[\s-]/g, ''))) doc.fonts.push({ name: n, boxes: [] })
        }
        if (!doc.colorMode) doc.colorMode = xmp.colorMode
        // Illustrator keeps no color mode field for RGB files: go by the document swatches' mode.
        if (!doc.colorMode) {
          const modes = xmp.swatches.filter(s => !/spot/i.test(s.type)).map(s => s.mode.toUpperCase())
          const rgb = modes.filter(m => m === 'RGB').length, cmyk = modes.filter(m => m === 'CMYK').length
          if (rgb + cmyk >= 3) doc.colorMode = rgb > cmyk ? 'RGB' : 'CMYK'
        }
        if (doc.docPpi == null && doc.source === 'psd') doc.docPpi = xmp.ppi
        if (doc.source !== 'psd') {
          const embedded = /embed/i
          doc.links.push(...xmp.links.filter(l => !embedded.test(l.form)).map(l => base(l.path)))
        }
        if (xmp.pages) doc.pageCount = Math.max(doc.pageCount, xmp.pages)
        doc.spotSwatches = xmp.swatches.filter(s => /spot/i.test(s.type) || /pantone/i.test(s.name)).map(s => s.name)
        const want = doc.colorMode
        if (want === 'CMYK' || want === 'RGB') doc.swatchModeMismatch = xmp.swatches.filter(s => s.mode && !/spot/i.test(s.type) && s.mode.toUpperCase() !== want && !/gray|lab/i.test(s.mode) && !/registration|none/i.test(s.name)).map(s => `${s.name} (${s.mode})`)
        if (doc.source === 'psd' && xmp.textLayers.length && !doc.texts.length) doc.texts = xmp.textLayers.map(t => ({ page: 0, box: null, text: t.text, font: '', layer: t.layer }))
        doc.creator = doc.creator ?? xmp.creator
        // InDesign without a PDF, or Illustrator without the PDF part: the page size from the file itself.
        if (!doc.sizes.length) {
          const { readArtInfo } = await import('../template-csv/art-info')
          const a = readArtInfo(bytes)
          if (a) {
            const toMm = a.unit === 'mm' ? 1 : a.unit === 'cm' ? 10 : a.unit === 'in' ? 25.4 : 0
            doc.sizes = [toMm ? { label: 'Page', wMm: a.width * toMm, hMm: a.height * toMm } : { label: 'Page', wPx: Math.round(a.width), hPx: Math.round(a.height) }]
            if (a.pages && !doc.pageCount) doc.pageCount = a.pages
          }
        }
      }
      facts.doc = doc
    } catch (e) {
      facts.error = `The template file could not be read (${e instanceof Error ? e.message : 'unknown error'}).`
    }
  }
  return facts
}

// The raw scan of the PDF bytes: every embedded image with its color mode, spot colors in the artwork, and
// Illustrator's layers and images (hidden ones too).
async function addScan(doc: DocFacts, bytes: Uint8Array, steps: (s: string) => void) {
  steps('Looking through every object in the file')
  try {
    const { scanPdf } = await import('./pdfscan')
    const s = await scanPdf(bytes)
    const colors = { RGB: 0, CMYK: 0, Gray: 0, Spot: 0, Other: 0 }
    for (const im of s.images) colors[im.color]++
    doc.imageColors = colors
    doc.artSpots = s.spots
    const drawn = new Set(doc.images.map(i => `${i.width}x${i.height}`))
    doc.unusedImages = s.images.filter(im => !drawn.has(`${im.width}x${im.height}`)).map(im => ({ width: im.width, height: im.height, color: im.color }))
    if (s.ai) {
      doc.aiRasters = s.ai.rasters
      const off = s.ai.layers.filter(l => !l.visible).map(l => l.name || 'Layer')
      doc.hiddenLayers = [...new Set([...(doc.hiddenLayers ?? []), ...off])]
    }
  } catch (e) {
    doc.note = [doc.note, `The deep object scan did not finish (${e instanceof Error ? e.message : String(e)}).`].filter(Boolean).join(' ')
  }
}

function xmpDoc(note: string): DocFacts {
  return { source: 'xmp', colorMode: null, docPpi: null, pages: [], pageCount: 0, sizes: [], texts: [], fonts: [], images: [], links: [], spotSwatches: [], swatchModeMismatch: [], outside: [], nestedSmart: [], creator: null, note }
}

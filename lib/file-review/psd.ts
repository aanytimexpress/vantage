import type { Box, DocFacts, FontUse, Page, PlacedImage, TextRun } from './types'
import { displayUrl } from './image'

// Photoshop templates (.psdt) read in the browser with ag-psd: color mode, resolution, artboards (pages), every text
// layer with its fonts and box, every Smart Object with its real resolution, linked and nested Smart Objects, and
// layers that sit outside the artboards. Layer pixels are skipped (only the flattened image is decoded), so even
// large files fit in memory.

type L = {
  name?: string; hidden?: boolean; top?: number; left?: number; bottom?: number; right?: number; children?: L[]
  text?: { text: string; transform?: number[]; style?: { font?: { name: string }; fontSize?: number }; styleRuns?: { style: { font?: { name: string } } }[] }
  placedLayer?: { id: string; type?: string; transform: number[]; width?: number; height?: number; external?: boolean }
  artboard?: { rect: { top: number; left: number; bottom: number; right: number } }
}
export type P = {
  width: number; height: number; colorMode?: number; children?: L[]; canvas?: HTMLCanvasElement
  imageResources?: { resolutionInfo?: { horizontalResolution: number; horizontalResolutionUnit: 'PPI' | 'PPCM' }; thumbnail?: HTMLCanvasElement }
  linkedFiles?: { id: string; name: string; type?: string; data?: Uint8Array }[]
}

const isPsd = (b?: Uint8Array) => !!b && b.length > 4 && b[0] === 0x38 && b[1] === 0x42 && b[2] === 0x50 && b[3] === 0x53

export async function readPhotoshop(bytes: Uint8Array, onStep?: (s: string) => void): Promise<DocFacts> {
  const { readPsd } = await import('ag-psd')
  onStep?.('Reading Photoshop layers')
  let psd: P
  try {
    psd = readPsd(bytes, { skipLayerImageData: true, skipThumbnail: false, logMissingFeatures: false }) as unknown as P
  } catch {
    // Not enough memory for the flattened image: read the layers alone.
    psd = readPsd(bytes, { skipLayerImageData: true, skipCompositeImageData: true, logMissingFeatures: false }) as unknown as P
  }
  const hasSmart = (data: Uint8Array) => {
    try {
      const inner = readPsd(data, { skipLayerImageData: true, skipCompositeImageData: true, skipThumbnail: true, skipLinkedFilesData: true, logMissingFeatures: false }) as unknown as P
      const walk = (ls?: L[]): boolean => (ls ?? []).some(l => !!l.placedLayer || walk(l.children))
      return walk(inner.children)
    } catch { return false }
  }
  return analyzePsd(psd, hasSmart, onStep)
}

export async function analyzePsd(psd: P, hasSmart: (data: Uint8Array) => boolean, onStep?: (s: string) => void): Promise<DocFacts> {
  const res = psd.imageResources?.resolutionInfo
  const docPpi = res ? (res.horizontalResolutionUnit === 'PPCM' ? res.horizontalResolution * 2.54 : res.horizontalResolution) : null
  const colorMode = psd.colorMode === 3 ? 'RGB' : psd.colorMode === 4 ? 'CMYK' : psd.colorMode === 1 ? 'Gray' : psd.colorMode == null ? null : 'Other'

  // Pages: one per artboard, else the whole canvas.
  type Rect = { top: number; left: number; bottom: number; right: number }
  const boards: { name: string; rect: Rect }[] = []
  for (const l of psd.children ?? []) if (l.artboard) boards.push({ name: l.name ?? `Artboard ${boards.length + 1}`, rect: l.artboard.rect })
  const rects: { name: string; rect: Rect }[] = boards.length ? boards : [{ name: 'Canvas', rect: { top: 0, left: 0, bottom: psd.height, right: psd.width } }]

  const full = psd.canvas ?? psd.imageResources?.thumbnail
  const fullScale = full ? full.width / psd.width : 1
  const pages: Page[] = []
  onStep?.('Drawing pages')
  for (const [i, r] of rects.entries()) {
    const w = r.rect.right - r.rect.left, h = r.rect.bottom - r.rect.top
    let url = ''
    if (full) {
      const c = document.createElement('canvas')
      const scale = Math.min(1, 1600 / Math.max(w, h))
      c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale))
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
      ctx.drawImage(full, r.rect.left * fullScale, r.rect.top * fullScale, w * fullScale, h * fullScale, 0, 0, c.width, c.height)
      url = (await displayUrl(c, 1600)).url
    }
    const mm = (px: number) => docPpi ? px / docPpi * 25.4 : undefined
    pages.push({ index: i, url, width: w, height: h, label: r.name, widthPx: w, heightPx: h, widthMm: mm(w), heightMm: mm(h) })
  }
  const pageOf = (b: Box | null) => {
    if (!b) return { page: 0, box: null as Box | null }
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2
    const i = rects.findIndex(r => cx >= r.rect.left && cx <= r.rect.right && cy >= r.rect.top && cy <= r.rect.bottom)
    if (i === -1) return { page: -1, box: null }
    const r = rects[i].rect
    return { page: i, box: { x: b.x - r.left, y: b.y - r.top, w: b.w, h: b.h } }
  }

  const texts: TextRun[] = [], images: PlacedImage[] = [], links: string[] = []
  const outside: DocFacts['outside'] = [], nestedSmart: DocFacts['nestedSmart'] = []
  const fonts = new Map<string, FontUse>()
  const files = new Map((psd.linkedFiles ?? []).map(f => [f.id, f]))
  const nestedCache = new Map<string, boolean>()

  const walk = (layers: L[] | undefined, inBoard: Rect | null, top: boolean) => {
    for (const l of layers ?? []) {
      const board = l.artboard?.rect ?? inBoard
      let b: Box | null = l.right != null && l.left != null && l.bottom != null && l.top != null && l.right > l.left && l.bottom > l.top
        ? { x: l.left, y: l.top, w: l.right - l.left, h: l.bottom - l.top } : null
      // A text layer without a box: estimate one from where the text starts and its size.
      if (!b && l.text?.transform && l.text.transform.length >= 6) {
        const t = l.text.transform, size = (l.text.style?.fontSize ?? 24) * Math.hypot(t[0], t[1])
        const longest = Math.max(1, ...l.text.text.split(/\r|\n/).map(x => x.length))
        b = { x: t[4], y: t[5] - size, w: Math.min(size * 0.55 * longest, psd.width), h: size * 1.25 * Math.max(1, l.text.text.split(/\r|\n/).length) }
      }
      // Outside artboards: a layer next to the artboards, or a layer inside one whose box is fully off it.
      if (boards.length && b && !l.artboard && !l.hidden) {
        const off = !board || b.x >= board.right || b.x + b.w <= board.left || b.y >= board.bottom || b.y + b.h <= board.top
        if (off && (top || board)) outside.push({ page: -1, box: b, layer: l.name ?? 'Layer' })
      }
      if (l.text) {
        const names = new Set<string>()
        if (l.text.style?.font?.name) names.add(l.text.style.font.name)
        for (const r of l.text.styleRuns ?? []) if (r.style.font?.name) names.add(r.style.font.name)
        const at = pageOf(b)
        for (const n of names) {
          const f = fonts.get(n) ?? { name: n, boxes: [] }
          if (at.box && at.page >= 0) f.boxes.push({ page: at.page, box: at.box })
          fonts.set(n, f)
        }
        texts.push({ page: Math.max(0, at.page), box: at.box, text: l.text.text, font: [...names].join(', '), hidden: !!l.hidden, layer: l.name })
      }
      if (l.placedLayer) {
        const pl = l.placedLayer
        const file = files.get(pl.id)
        const at = pageOf(b)
        const linked = !!pl.external || (!!file && !file.data)
        if (linked) links.push(file?.name ?? l.name ?? 'Smart Object')
        const t = pl.transform
        if (t?.length >= 4 && pl.width && docPpi && pl.type !== 'vector') {
          const placedW = Math.hypot(t[2] - t[0], t[3] - t[1])
          if (placedW > 0) images.push({ page: Math.max(0, at.page), box: at.box, ppi: docPpi * pl.width / placedW, name: l.name ?? file?.name ?? 'Smart Object', linked })
        }
        if (file?.data && isPsd(file.data)) {
          let nested = nestedCache.get(pl.id)
          if (nested === undefined) { nested = file.data.length < 300 * 1024 * 1024 && hasSmart(file.data); nestedCache.set(pl.id, nested) }
          if (nested) nestedSmart.push({ page: Math.max(0, at.page), box: at.box, layer: l.name ?? 'Smart Object' })
        }
      }
      walk(l.children, board, false)
    }
  }
  onStep?.('Checking layers')
  walk(psd.children, null, true)

  return {
    source: 'psd', colorMode, docPpi, pages, pageCount: pages.length,
    sizes: pages.map(p => ({ label: p.label, wPx: p.widthPx, hPx: p.heightPx, wMm: p.widthMm, hMm: p.heightMm })),
    texts, fonts: [...fonts.values()], images, links, spotSwatches: [], swatchModeMismatch: [], outside, nestedSmart,
    creator: 'Adobe Photoshop', note: full ? undefined : 'The flattened image is missing (save with Maximize Compatibility), so pages are shown without the design.',
  }
}

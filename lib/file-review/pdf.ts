import type { Box, DocFacts, FontUse, Page, PlacedImage, TextRun } from './types'

// Illustrator templates (.ait saved with "Create PDF Compatible File", Illustrator's default) and PDF exports of
// InDesign templates, read with pdf.js: every artboard or page drawn, every piece of text with its font and box,
// and every placed image with its real resolution (its pixels divided by the size it is drawn at).

const PDFJS_VERSION = '6.5.438'
type Matrix = [number, number, number, number, number, number]
const mul = (m1: Matrix, m2: Matrix): Matrix => [
  m1[0] * m2[0] + m1[2] * m2[1], m1[1] * m2[0] + m1[3] * m2[1],
  m1[0] * m2[2] + m1[2] * m2[3], m1[1] * m2[2] + m1[3] * m2[3],
  m1[0] * m2[4] + m1[2] * m2[5] + m1[4], m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
]
const apply = (m: Matrix, x: number, y: number) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
const boxOf = (pts: number[][]): Box => {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1])
  const x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

export const isPdf = (b: Uint8Array) => b.length > 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46

export async function readPdfDoc(bytes: Uint8Array, opts: { maxPages?: number; onStep?: (s: string) => void } = {}): Promise<DocFacts> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.min.mjs`
  // pdf.js takes ownership of the buffer it is given, so it gets a copy.
  const task = pdfjs.getDocument({ data: bytes.slice(), fontExtraProperties: true }) // fontExtraProperties: real font names
  const doc = await task.promise
  const OPS = pdfjs.OPS
  const pages: Page[] = [], texts: TextRun[] = [], images: PlacedImage[] = []
  const objectImages: NonNullable<DocFacts['objectImages']> = []
  // PDF layers (optional content): Illustrator layers when saved with "Create Acrobat Layers", InDesign layers.
  type Occ = { isVisible(g: unknown): boolean; getGroup(id: string): { name?: string } | null; setVisibility(id: string, v: boolean): void; [Symbol.iterator](): IterableIterator<[string, { name?: string; visible?: boolean }]> }
  const occ = await (doc as unknown as { getOptionalContentConfig(): Promise<Occ> }).getOptionalContentConfig().catch(() => null)
  const groups: Record<string, { name?: string; visible?: boolean }> = occ ? Object.fromEntries([...occ]) : {}
  const hiddenLayers = Object.values(groups).filter(g => g.visible === false).map(g => g.name || 'Layer')
  let occAll: Occ | null = null
  if (hiddenLayers.length) {
    occAll = await (doc as unknown as { getOptionalContentConfig(): Promise<Occ> }).getOptionalContentConfig().catch(() => null)
    for (const id of Object.keys(groups)) occAll?.setVisibility(id, true)
  }
  const fonts = new Map<string, FontUse>()
  let renderError = ''
  const count = Math.min(doc.numPages, opts.maxPages ?? 60)
  for (let n = 1; n <= count; n++) {
    opts.onStep?.(`Drawing page ${n} of ${count}`)
    const page = await doc.getPage(n)
    const base = page.getViewport({ scale: 1 })
    const scale = Math.min(2, 1600 / Math.max(base.width, base.height))
    const vp = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
    // A page that can't be drawn still gets its text and images checked.
    let url = ''
    try {
      await page.render({ canvas, canvasContext: ctx, viewport: vp } as never).promise
      const blob: Blob = await new Promise(res => canvas.toBlob(b => res(b ?? new Blob()), 'image/jpeg', 0.86))
      url = URL.createObjectURL(blob)
    } catch (e) { renderError = e instanceof Error ? e.message : String(e) }
    // The same page with the hidden layers switched on, so marks on hidden images can be seen and logos found.
    let urlAll: string | undefined
    if (occAll) {
      try {
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
        await page.render({ canvas, canvasContext: ctx, viewport: vp, optionalContentConfigPromise: Promise.resolve(occAll) } as never).promise
        const blob: Blob = await new Promise(res => canvas.toBlob(b => res(b ?? new Blob()), 'image/jpeg', 0.86))
        urlAll = URL.createObjectURL(blob)
      } catch { /* the normal render is enough */ }
    }
    const wPt = base.width, hPt = base.height
    pages.push({ index: n - 1, url, urlAll, width: canvas.width, height: canvas.height, label: `Page ${n}`, widthMm: wPt / 72 * 25.4, heightMm: hPt / 72 * 25.4, widthPx: Math.round(wPt), heightPx: Math.round(hPt) })
    const view = vp.transform as Matrix

    // Text, with the real font name (the subset prefix "ABCDEF+" taken off).
    const content = await page.getTextContent()
    const fontName = (id: string) => {
      try {
        const f = page.commonObjs.has(id) ? page.commonObjs.get(id) as { name?: string } : null
        return (f?.name ?? id).replace(/^[A-Z]{6}\+/, '')
      } catch { return id }
    }
    for (const it of content.items as unknown as { str: string; transform: Matrix; width: number; height: number; fontName: string }[]) {
      if (!it.str || !it.str.trim()) continue
      const m = mul(view, it.transform)
      const fh = Math.hypot(m[2], m[3]) || it.height * scale
      const w = it.width * scale
      const box: Box = { x: m[4], y: m[5] - fh, w: Math.max(1, w), h: fh * 1.15 }
      const font = fontName(it.fontName)
      texts.push({ page: n - 1, box, text: it.str, font })
      const f = fonts.get(font) ?? { name: font, boxes: [] }
      f.boxes.push({ page: n - 1, box })
      fonts.set(font, f)
    }

    // Placed images: follow the drawing operations and the current transform.
    const ops = await page.getOperatorList()
    let ctm: Matrix = [1, 0, 0, 1, 0, 0]
    const stack: Matrix[] = []
    const marked: { oc: unknown | null }[] = [] // marked content; oc: the layer (optional content) it belongs to
    const hiddenNow = () => !!occ && marked.some(m => m.oc && !occ.isVisible(m.oc))
    const layerNow = () => { for (let k = marked.length - 1; k >= 0; k--) { const oc = marked[k].oc as { id?: string } | null; if (oc?.id) return occ?.getGroup(oc.id)?.name } return undefined }
    const pageBox: Box = { x: 0, y: 0, w: canvas.width, h: canvas.height }
    const pending: { id: string; idx: number }[] = []
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i], args = ops.argsArray[i] as unknown[]
      if (fn === OPS.beginMarkedContentProps) marked.push({ oc: args?.[0] === 'OC' ? args[1] ?? null : null })
      else if (fn === OPS.beginMarkedContent) marked.push({ oc: null })
      else if (fn === OPS.endMarkedContent) marked.pop()
      else if (fn === OPS.save) stack.push(ctm)
      else if (fn === OPS.restore) ctm = stack.pop() ?? ctm
      else if (fn === OPS.transform) ctm = mul(ctm, args as Matrix)
      else if (fn === OPS.paintFormXObjectBegin) { stack.push(ctm); if (Array.isArray(args[0]) && (args[0] as number[]).length === 6) ctm = mul(ctm, args[0] as Matrix) }
      else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? ctm
      else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
        const w = fn === OPS.paintImageXObject ? Number(args[1]) : Number((args[0] as { width?: number })?.width)
        const h = fn === OPS.paintImageXObject ? Number(args[2]) : Number((args[0] as { height?: number })?.height)
        const drawnW = Math.hypot(ctm[0], ctm[1]), drawnH = Math.hypot(ctm[2], ctm[3])
        if (!w || !h || drawnW < 2 || drawnH < 2) continue
        const ppi = Math.min(w / (drawnW / 72), h / (drawnH / 72))
        const m = mul(view, ctm)
        const box = boxOf([apply(m, 0, 0), apply(m, 1, 0), apply(m, 0, 1), apply(m, 1, 1)])
        const hidden = hiddenNow()
        // Outside the artboard: the image's box goes past the page edges (a little slack for rounding).
        const tol = 2
        const fully = box.x >= pageBox.w - tol || box.y >= pageBox.h - tol || box.x + box.w <= tol || box.y + box.h <= tol
        const partly = !fully && (box.x < -tol || box.y < -tol || box.x + box.w > pageBox.w + tol || box.y + box.h > pageBox.h + tol)
        const img: PlacedImage = { page: n - 1, box, ppi, width: w, height: h, hidden, layer: layerNow(), outside: fully ? 'fully' : partly ? 'partly' : undefined, name: `Image ${images.filter(x => x.page === n - 1).length + 1} (${w} x ${h} px)` }
        images.push(img)
        if ((hidden || fully) && fn === OPS.paintImageXObject && typeof args[0] === 'string') pending.push({ id: args[0], idx: images.length - 1 })
      }
    }
    // Pictures of hidden and off-artboard images, for the logo check (they can't be seen on the drawn page).
    for (const { id, idx } of pending.slice(0, 6)) {
      const img = images[idx]
      const url = await objectPicture(page, id)
      if (url) objectImages.push({ name: img.name, url, page: img.page, box: img.box, why: img.hidden ? 'hidden' : 'outside' })
    }
    page.cleanup()
  }
  const total = doc.numPages
  await task.destroy()
  return {
    source: 'pdf', colorMode: null, docPpi: null, pages, pageCount: total,
    sizes: pages.map(p => ({ label: p.label, wMm: p.widthMm, hMm: p.heightMm, wPx: p.widthPx, hPx: p.heightPx })),
    texts, fonts: [...fonts.values()], images, objectImages, hiddenLayers, links: [], spotSwatches: [], swatchModeMismatch: [], outside: [], nestedSmart: [],
    creator: null, note: [total > count ? `Only the first ${count} of ${total} pages were drawn.` : '', renderError ? `Pages could not be drawn (${renderError}).` : ''].filter(Boolean).join(' ') || undefined,
  }
}

// An image of the page drawn into a small JPEG, from pdf.js's decoded image objects.
type PdfPage = { objs: { has(id: string): boolean; get(id: string): unknown }; commonObjs: { has(id: string): boolean; get(id: string): unknown } }
async function objectPicture(page: unknown, id: string): Promise<string | null> {
  const p = page as PdfPage
  const store = p.objs.has(id) ? p.objs : p.commonObjs.has(id) ? p.commonObjs : null
  if (!store) return null
  try {
    const o = store.get(id) as { bitmap?: ImageBitmap; data?: Uint8ClampedArray | Uint8Array; width?: number; height?: number; kind?: number } | null
    if (!o?.width || !o?.height) return null
    const scale = Math.min(1, 1200 / Math.max(o.width, o.height))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(o.width * scale)); c.height = Math.max(1, Math.round(o.height * scale))
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
    if (o.bitmap) ctx.drawImage(o.bitmap, 0, 0, c.width, c.height)
    else if (o.data) {
      const full = document.createElement('canvas')
      full.width = o.width; full.height = o.height
      const id2 = full.getContext('2d')!.createImageData(o.width, o.height)
      const src = o.data, dst = id2.data, px = o.width * o.height
      if (o.kind === 3) dst.set(src.subarray(0, px * 4))
      else if (o.kind === 2) for (let i = 0; i < px; i++) { dst[i * 4] = src[i * 3]; dst[i * 4 + 1] = src[i * 3 + 1]; dst[i * 4 + 2] = src[i * 3 + 2]; dst[i * 4 + 3] = 255 }
      else return null
      full.getContext('2d')!.putImageData(id2, 0, 0)
      ctx.drawImage(full, 0, 0, c.width, c.height)
    } else return null
    const blob: Blob = await new Promise(res => c.toBlob(b => res(b ?? new Blob()), 'image/jpeg', 0.85))
    return URL.createObjectURL(blob)
  } catch { return null }
}

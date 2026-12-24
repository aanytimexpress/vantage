import type { Box, DocFacts, FontUse, PlacedImage, TextRun } from './types'
import { readJpeg } from './jpeg'
import { readWords } from './image'

// An SVG checked as the design itself, in the browser: the browser draws it (the page with red marks), and the live
// SVG gives every text, font, image and group with its exact place, so problems are marked where they sit.
// Sizes: SVG user units are read as points (Illustrator's 1 px = 1 pt), unless the width says mm, cm, in or pt.

type M = { a: number; b: number; c: number; d: number; e: number; f: number }
const apply = (m: M, x: number, y: number) => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f })
function boxOf(el: SVGGraphicsElement, m: M | null = el.getCTM()): Box | null {
  try {
    const b = el.getBBox()
    if (!m || (!b.width && !b.height)) return null
    const pts = [apply(m, b.x, b.y), apply(m, b.x + b.width, b.y), apply(m, b.x, b.y + b.height), apply(m, b.x + b.width, b.y + b.height)]
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y)
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
  } catch { return null }
}
const cut = (a: Box, b: Box): Box | null => {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y), r = Math.min(a.x + a.w, b.x + b.w), btm = Math.min(a.y + a.h, b.y + b.h)
  return r > x && btm > y ? { x, y, w: r - x, h: btm - y } : null
}
const scaleBox = (b: Box, s: number): Box => ({ x: b.x * s, y: b.y * s, w: b.w * s, h: b.h * s })
// Illustrator writes layer names as ids: "_x20_" for a space, "_1_" suffixes for duplicates.
const layerName = (id: string) => id.replace(/_x([0-9A-F]{2})_/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/_\d+_$/, '').replace(/_/g, ' ').trim()
const units = (v: string | null): number | null => {
  const m = v?.trim().match(/^([\d.]+)\s*(mm|cm|in|pt|pc|px)?$/i)
  if (!m) return null
  const n = Number(m[1]), u = (m[2] ?? 'px').toLowerCase()
  return u === 'mm' ? n / 25.4 : u === 'cm' ? n / 2.54 : u === 'in' ? n : u === 'pc' ? n / 6 : n / 72 // inches
}

export async function readSvgDoc(blob: Blob, steps: (s: string) => void = () => {}): Promise<DocFacts> {
  const text = await blob.text()
  const parsed = new DOMParser().parseFromString(text, 'image/svg+xml')
  const root = parsed.documentElement
  if (root.nodeName.toLowerCase() !== 'svg' || parsed.getElementsByTagName('parsererror').length) throw new Error('This SVG could not be read (it is not valid SVG/XML).')
  const vbAttr = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number)
  const wAttr = root.getAttribute('width'), hAttr = root.getAttribute('height')
  const vb = vbAttr.length === 4 && vbAttr.every(n => Number.isFinite(n)) && vbAttr[2] > 0 && vbAttr[3] > 0
    ? { x: vbAttr[0], y: vbAttr[1], w: vbAttr[2], h: vbAttr[3] }
    : { x: 0, y: 0, w: parseFloat(wAttr ?? '') || 1000, h: parseFloat(hAttr ?? '') || 1000 }
  const widthIn = units(wAttr)
  const unitsPerInch = widthIn ? vb.w / widthIn : 72
  const knownUnit = /mm|cm|in|pt|pc/i.test(wAttr ?? '')

  // The page: drawn by the browser itself, no wider than 1600 px (tall web pages keep their full height up to 6000 px).
  steps('Drawing the SVG')
  const scale = Math.min(2, 1600 / vb.w, 6000 / vb.h)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(vb.w * scale)); canvas.height = Math.max(1, Math.round(vb.h * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
  let url = ''
  const src = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('draw')); img.src = src })
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const out: Blob = await new Promise(res => canvas.toBlob(b => res(b ?? new Blob()), 'image/jpeg', 0.86))
    url = URL.createObjectURL(out)
  } catch { /* the checks below still run */ } finally { URL.revokeObjectURL(src) }

  // Embedded pictures: their real size (for ppi) and colour mode, read before the live copy is made.
  steps('Reading the images in the SVG')
  const hrefOf = (el: Element) => el.getAttribute('href') ?? el.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? ''
  const natural = new Map<Element, { w: number; h: number; color: string } | null>()
  for (const el of Array.from(parsed.getElementsByTagName('image'))) {
    const href = hrefOf(el)
    if (!href.startsWith('data:')) { natural.set(el, null); continue }
    try {
      const b = await (await fetch(href)).blob()
      const bmp = await createImageBitmap(b)
      const head = /jpe?g/i.test(b.type) ? readJpeg(new Uint8Array(await b.slice(0, 1024 * 1024).arrayBuffer())) : null
      natural.set(el, { w: bmp.width, h: bmp.height, color: head?.ok ? (head.components === 4 ? 'CMYK' : head.components === 1 ? 'Gray' : 'RGB') : 'RGB' })
      bmp.close()
    } catch { natural.set(el, null) }
  }

  // A live copy, off screen, sized so 1 CSS px = 1 SVG unit: getBBox and getCTM then give places in the design.
  // Picture data is left out of the copy (sizes were read above) so it stays light.
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = 'position:fixed;left:-200000px;top:0;opacity:0;pointer-events:none;contain:layout paint;' // opacity, not visibility: visibility would pass down and make everything look hidden
  const live = document.importNode(root, true) as unknown as SVGSVGElement
  live.setAttribute('width', String(vb.w)); live.setAttribute('height', String(vb.h))
  live.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`)
  const pairs: [Element, SVGImageElement][] = []
  const srcImgs = Array.from(parsed.getElementsByTagName('image')), liveImgs = Array.from(live.getElementsByTagName('image'))
  srcImgs.forEach((s, i) => { if (liveImgs[i]) { pairs.push([s, liveImgs[i] as SVGImageElement]); liveImgs[i].removeAttribute('href'); liveImgs[i].removeAttributeNS('http://www.w3.org/1999/xlink', 'href') } })
  host.appendChild(live)
  document.body.appendChild(host)

  const page = { x: 0, y: 0, w: vb.w, h: vb.h }
  const texts: TextRun[] = [], images: PlacedImage[] = [], links: string[] = []
  const fonts = new Map<string, FontUse>()
  const outside: DocFacts['outside'] = []
  let hiddenCount = 0
  try {
    steps('Checking texts, fonts and images in the SVG')
    // Hidden: switched off on the element or any parent (display, visibility, opacity 0).
    const hidden = (el: Element) => {
      for (let n: Element | null = el; n && n !== live; n = n.parentElement) {
        const cs = getComputedStyle(n)
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse' || Number(cs.opacity) === 0) return true
      }
      return false
    }
    // Where something is drawn after clipping (Illustrator clip groups), in design units.
    const visibleBox = (el: SVGGraphicsElement): Box | null => {
      let b = boxOf(el)
      if (!b) return null
      for (let n: Element | null = el; n && n !== live; n = n.parentElement) {
        const ref = n.getAttribute('clip-path') ?? (n as HTMLElement).style?.clipPath ?? ''
        const id = ref.match(/url\(\s*["']?#([^"')]+)/)?.[1]
        const clip = id ? live.querySelector(`[id="${CSS.escape(id)}"]`) : null
        if (!clip) continue
        const m = (n as unknown as SVGGraphicsElement).getCTM?.() ?? null
        for (const shape of Array.from(clip.children) as SVGGraphicsElement[]) {
          const cb = boxOf(shape, m)
          if (cb) { b = cut(b, cb) ?? { ...b, w: 0, h: 0 } }
        }
      }
      return b
    }
    const layerOf = (el: Element) => { for (let n: Element | null = el.parentElement; n && n !== live; n = n.parentElement) if (n.id) return layerName(n.id); return '' }

    // Text: each <text> (or each positioned <tspan>) with its box and font family.
    for (const el of Array.from(live.querySelectorAll('text')) as SVGTextElement[]) {
      const parts = Array.from(el.querySelectorAll('tspan')).filter(t => t.hasAttribute('x') || t.hasAttribute('y')) as SVGTSpanElement[]
      for (const t of parts.length ? parts : [el]) {
        const s = (t.textContent ?? '').replace(/\s+/g, ' ').trim()
        if (!s) continue
        const b = boxOf(t)
        const off = hidden(t)
        if (off) hiddenCount++
        const family = getComputedStyle(t).fontFamily.split(',')[0].replace(/["']/g, '').trim()
        texts.push({ page: 0, box: b ? scaleBox(b, scale) : null, text: s, font: family, hidden: off || undefined, layer: layerOf(t) || undefined })
        if (family) {
          const f = fonts.get(family) ?? { name: family, boxes: [] }
          if (b && f.boxes.length < 40) f.boxes.push({ page: 0, box: scaleBox(b, scale) })
          fonts.set(family, f)
        }
      }
    }
    // Layer and group names (Illustrator exports them as ids): checked for brand names, marked on the group.
    for (const g of Array.from(live.querySelectorAll('g[id]')) as SVGGElement[]) {
      const name = layerName(g.id)
      if (!name) continue
      const b = boxOf(g)
      texts.push({ page: 0, box: b ? scaleBox(b, scale) : null, text: '', font: '', layer: name })
    }
    // Images: linked or embedded, effective ppi, hidden, outside the artboard.
    for (const [srcEl, el] of pairs) {
      const href = hrefOf(srcEl)
      const name = el.id ? layerName(el.id) : layerOf(el) || 'Image'
      const b = boxOf(el), vis = visibleBox(el)
      const off = hidden(el)
      if (off) hiddenCount++
      const nat = natural.get(srcEl)
      if (!href.startsWith('data:')) { const file = decodeURIComponent(href.split(/[\\/]/).pop() ?? href); if (file && !links.includes(file)) links.push(file) }
      const shownIn = b ? b.w / unitsPerInch : 0
      const ppi = nat && shownIn > 0 ? nat.w / shownIn : 0
      const out = vis && cut(vis, page) ? (vis.x < -0.5 || vis.y < -0.5 || vis.x + vis.w > page.w + 0.5 || vis.y + vis.h > page.h + 0.5 ? 'partly' as const : undefined) : vis ? 'fully' as const : undefined
      images.push({ page: 0, box: vis && vis.w ? scaleBox(vis, scale) : b ? scaleBox(b, scale) : null, ppi: ppi || 9999, name, linked: !href.startsWith('data:') || undefined, hidden: off || undefined, outside: out, width: nat?.w, height: nat?.h })
    }
    // Other artwork lying wholly off the artboard.
    for (const el of Array.from(live.querySelectorAll('path,rect,circle,ellipse,polygon,polyline,line,text,use')) as SVGGraphicsElement[]) {
      if (el.closest('defs,clipPath,mask,symbol,pattern,marker')) continue
      const vis = visibleBox(el)
      if (vis && vis.w > 0 && vis.h > 0 && !cut(vis, page)) outside.push({ page: 0, box: scaleBox(vis, scale), layer: layerOf(el) || el.nodeName })
    }
  } finally { host.remove() }

  const colors = { RGB: 0, CMYK: 0, Gray: 0, Spot: 0, Other: 0 }
  for (const v of natural.values()) if (v) colors[v.color as 'RGB' | 'CMYK' | 'Gray']++

  // Outlined text: nothing live to read, so the drawn page is read with OCR (no font check possible then).
  let ocrNote = ''
  if (!texts.some(t => t.text) && url) {
    steps('Reading the text on the SVG (OCR)')
    const words = await readWords(canvas).catch(() => null)
    for (const w of words ?? []) if (w.confidence >= 80) texts.push({ page: 0, box: w.box, text: w.text, font: '' })
    ocrNote = ' The SVG has no live text (outlined), so its text was read from the picture: check spelling marks yourself.'
  }

  const generator = text.slice(0, 4000).match(/Generator:\s*([^-\n]+?)\s*(?:-->|,|\n)/)?.[1] ?? null
  const sizes = knownUnit && widthIn ? [{ label: 'Artboard', wMm: widthIn * 25.4, hMm: widthIn * 25.4 * vb.h / vb.w }] : [{ label: 'Artboard', wPx: Math.round(vb.w), hPx: Math.round(vb.h) }]
  return {
    source: 'pdf', colorMode: 'RGB', docPpi: null,
    pages: [{ index: 0, url, width: canvas.width, height: canvas.height, label: 'Design', ...(knownUnit && widthIn ? { widthMm: widthIn * 25.4, heightMm: widthIn * 25.4 * vb.h / vb.w } : { widthPx: Math.round(vb.w), heightPx: Math.round(vb.h) }) }],
    pageCount: 1, sizes, texts, fonts: [...fonts.values()], images, links, spotSwatches: [], swatchModeMismatch: [], outside, nestedSmart: [],
    creator: generator, imageColors: natural.size ? colors : undefined,
    hiddenLayers: hiddenCount ? [`${hiddenCount} hidden ${hiddenCount === 1 ? 'item' : 'items'} in the SVG`] : undefined,
    note: `SVG checked as the design: drawn by the browser, with every text, font and image read from the file itself. SVG is always RGB; image resolution counts ${Math.round(unitsPerInch)} SVG units as one inch${knownUnit ? '' : ' (Illustrator: 1 px = 1 pt)'}.${ocrNote}`,
  }
}

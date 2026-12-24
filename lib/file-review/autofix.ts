import type { Box, ImageFacts, TemplateFacts } from './types'
import type { Source } from './read'
import { PREVIEW, TEMPLATE_EXT, THUMB } from './rules'
import { bitmapFrom, displayUrl } from './image'
import { readJpeg } from './jpeg'

// What the site can fix by itself: the two JPGs (name, real JPEG, size, RGB, resolution) and the package (one ZIP with
// exactly the 3 files Adobe wants). The template file itself is never changed.
export type FitMode = 'fit' | 'crop' // for a picture of another shape: the whole picture with filled edges, or cut to size
type Kind = 'thumb' | 'preview'
const LABEL: Record<Kind, string> = { thumb: THUMB.name, preview: PREVIEW.name }

// The size the picture gets. null: it can't be done without redoing the preview (a page strip that is too long).
function goal(kind: Kind, w: number, h: number): { w: number; h: number } | null {
  if (!w || !h) return null
  if (kind === 'thumb') return { w: THUMB.width, h: THUMB.height }
  const high = Math.round(h * PREVIEW.width / w)
  return high > PREVIEW.maxHeight ? null : { w: PREVIEW.width, h: Math.max(PREVIEW.minHeight, high) }
}
const sameShape = (w: number, h: number, g: { w: number; h: number }) => Math.abs(w / h - g.w / g.h) / (g.w / g.h) < 0.012

function wrong(img: ImageFacts, kind: Kind): string[] {
  const out: string[] = [], g = goal(kind, img.width, img.height)
  if (img.name !== LABEL[kind]) out.push('name')
  if (!img.ok) out.push('type')
  if (g && (g.w !== img.width || g.h !== img.height)) out.push('size')
  if (img.ok && img.components !== 3) out.push('RGB')
  if (img.ok && (img.ppi == null || img.ppi < 71.5)) out.push('72 ppi')
  return out
}
export const previewTooTall = (img: ImageFacts | null) => !!img && img.width > 0 && !goal('preview', img.width, img.height)

export type FixPlan = { items: string[]; shape: boolean; small: string[]; canZip: boolean }
export function fixPlan(f: TemplateFacts): FixPlan {
  const items: string[] = [], small: string[] = []
  let shape = false
  for (const kind of ['thumb', 'preview'] as const) {
    const img = f[kind]
    if (!img || !img.width) continue
    const w = wrong(img, kind), g = goal(kind, img.width, img.height)
    if (w.length) items.push(`${LABEL[kind]}: ${w.join(', ')}`)
    if (g && !sameShape(img.width, img.height, g)) shape = true
    if (g && img.width < g.w * 0.8) small.push(LABEL[kind])
  }
  if (f.extras.length) items.push(`${f.extras.length} extra ${f.extras.length === 1 ? 'file' : 'files'} left out`)
  const jpgs = !!f.thumb?.width && !!f.preview?.width && !previewTooTall(f.preview)
  return { items, shape, small, canZip: jpgs && f.templateCount === 1 && !!f.template && TEMPLATE_EXT.test(f.template.name) }
}

// 72 ppi written in the JPEG's own header, without touching the picture.
export function setPpi(b: Uint8Array, ppi = 72): Uint8Array {
  const den = [1, ppi >> 8, ppi & 255, ppi >> 8, ppi & 255]
  if (b[2] === 0xff && b[3] === 0xe0 && b[6] === 0x4a && b[7] === 0x46 && b[8] === 0x49 && b[9] === 0x46) { const out = b.slice(); out.set(den, 13); return out }
  const app0 = [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, ...den, 0, 0]
  const out = new Uint8Array(b.length + app0.length)
  out.set(b.subarray(0, 2)); out.set(app0, 2); out.set(b.subarray(2), 2 + app0.length)
  return out
}
const hasExif = (b: Uint8Array) => { for (let i = 0; i < Math.min(b.length, 65_536) - 4; i++) if (b[i] === 0x45 && b[i + 1] === 0x78 && b[i + 2] === 0x69 && b[i + 3] === 0x66 && b[i + 4] === 0) return true; return false }

// The average colour of the picture's edge, for the filled strips.
function edgeColor(bmp: ImageBitmap): string {
  const c = document.createElement('canvas'); c.width = c.height = 24
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.fillStyle = '#fff'; x.fillRect(0, 0, 24, 24); x.drawImage(bmp, 0, 0, 24, 24)
  const d = x.getImageData(0, 0, 24, 24).data
  let r = 0, g = 0, b = 0, n = 0
  for (let i = 0; i < 576; i++) { const px = i % 24, py = (i / 24) | 0; if (px && py && px < 23 && py < 23) continue; r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2]; n++ }
  return `rgb(${Math.round(r / n)},${Math.round(g / n)},${Math.round(b / n)})`
}

async function fixImage(blob: Blob, img: ImageFacts, kind: Kind, mode: FitMode): Promise<{ blob: Blob; facts: ImageFacts }> {
  const todo = wrong(img, kind)
  if (!todo.length) return { blob, facts: img }
  const bytes = new Uint8Array(await blob.arrayBuffer())
  // Only the name or the resolution: the picture itself stays exactly as it is.
  if (todo.every(t => t === 'name' || t === '72 ppi') && !(todo.includes('72 ppi') && img.ppi != null && hasExif(bytes))) {
    const out = todo.includes('72 ppi') ? setPpi(bytes) : bytes
    return { blob: new Blob([out as BlobPart], { type: 'image/jpeg' }), facts: { ...img, ...readJpeg(out), name: LABEL[kind] } }
  }
  const bmp = await bitmapFrom(blob), g = bmp && goal(kind, bmp.width, bmp.height)
  if (!bmp || !g) throw new Error(`${LABEL[kind]} could not be fixed here.`)
  const same = sameShape(bmp.width, bmp.height, g), pick = mode === 'crop' ? Math.max : Math.min
  const s = pick(g.w / bmp.width, g.h / bmp.height)
  const w = same ? g.w : bmp.width * s, h = same ? g.h : bmp.height * s, dx = (g.w - w) / 2, dy = (g.h - h) / 2
  const c = document.createElement('canvas'); c.width = g.w; c.height = g.h
  const x = c.getContext('2d')!
  x.imageSmoothingQuality = 'high'
  x.fillStyle = edgeColor(bmp); x.fillRect(0, 0, g.w, g.h); x.drawImage(bmp, dx, dy, w, h)
  const raw: Blob | null = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.95))
  if (!raw) throw new Error(`${LABEL[kind]} could not be saved.`)
  const out = setPpi(new Uint8Array(await raw.arrayBuffer()))
  // What was found on the old picture moves along to its place on the new one.
  const kx = w / bmp.width, ky = h / bmp.height
  const move = (b: Box): Box => ({ x: b.x * kx + dx, y: b.y * ky + dy, w: b.w * kx, h: b.h * ky })
  const { url } = await displayUrl(c, 1600)
  bmp.close()
  return { blob: new Blob([out as BlobPart], { type: 'image/jpeg' }), facts: { ...img, ...readJpeg(out), name: LABEL[kind], url, words: img.words.map(v => ({ ...v, box: move(v.box) })), logos: img.logos.map(v => ({ ...v, box: move(v.box) })) } }
}

export type Parts = { template?: Blob; thumb?: Blob; preview?: Blob }
// The three files of a source, found the same way the check found them.
export function partsOf(src: Source, f: TemplateFacts): Parts {
  const top = (name?: string) => name ? src.files.find(x => x.path === name)?.blob : undefined
  return { template: top(f.template?.name), thumb: top(f.thumb?.name), preview: top(f.preview?.name) }
}

export async function autoFix(f: TemplateFacts, parts: Parts, mode: FitMode): Promise<{ facts: TemplateFacts; parts: Parts }> {
  const next: TemplateFacts = { ...f }, out: Parts = { ...parts }
  for (const kind of ['thumb', 'preview'] as const) {
    const img = f[kind], blob = parts[kind]
    if (!img || !blob || (kind === 'preview' && previewTooTall(img))) continue
    const r = await fixImage(blob, img, kind, mode)
    next[kind] = r.facts; out[kind] = r.blob
  }
  if (fixPlan(f).canZip) { next.extras = []; next.kind = 'zip'; next.key = zipName(f); next.entries = [f.template!.name, THUMB.name, PREVIEW.name] }
  return { facts: next, parts: out }
}

export const zipName = (f: TemplateFacts) => `${f.key.replace(/\.zip$/i, '')}.zip`
export async function makeZip(f: TemplateFacts, p: Parts): Promise<Blob> {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  zip.file(f.template!.name, p.template!, { compression: 'DEFLATE', compressionOptions: { level: 4 } })
  zip.file(THUMB.name, p.thumb!); zip.file(PREVIEW.name, p.preview!)
  return zip.generateAsync({ type: 'blob', mimeType: 'application/zip' })
}

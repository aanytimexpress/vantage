import type { Word } from './types'

// Browser helpers for pictures: decode, shrink for display, fingerprint and read text (OCR).

export async function bitmapFrom(blob: Blob): Promise<ImageBitmap | null> {
  try { return await createImageBitmap(blob) } catch { return null }
}

// A copy no wider than max px, as a JPEG object URL (pages of big files would use too much memory at full size).
export async function displayUrl(source: CanvasImageSource & { width: number; height: number }, max = 1600): Promise<{ url: string; scale: number }> {
  const scale = Math.min(1, max / Math.max(source.width, source.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(source.width * scale)); c.height = Math.max(1, Math.round(source.height * scale))
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(source, 0, 0, c.width, c.height)
  const blob: Blob = await new Promise(res => c.toBlob(b => res(b ?? new Blob()), 'image/jpeg', 0.86))
  return { url: URL.createObjectURL(blob), scale }
}

// Small JPEG as base64 for the AI logo check.
export async function smallBase64(source: CanvasImageSource & { width: number; height: number }, max = 1280): Promise<string> {
  const scale = Math.min(1, max / Math.max(source.width, source.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(source.width * scale)); c.height = Math.max(1, Math.round(source.height * scale))
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(source, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.82).split(',')[1] ?? ''
}

// 64-bit difference hash: shrink to 9x8 gray, compare neighbours. Near-identical designs give hashes that differ
// in only a few bits.
export function dHash(source: CanvasImageSource): string {
  const c = document.createElement('canvas'); c.width = 9; c.height = 8
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(source, 0, 0, 9, 8)
  const d = ctx.getImageData(0, 0, 9, 8).data
  const g = (x: number, y: number) => { const i = (y * 9 + x) * 4; return d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114 }
  let bits = ''
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += g(x, y) > g(x + 1, y) ? '1' : '0'
  let hex = ''
  for (let i = 0; i < 64; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16)
  return hex
}
export function hamming(a: string, b: string) {
  let n = 0
  for (let i = 0; i < Math.min(a.length, b.length); i++) { let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (x) { n += x & 1; x >>= 1 } }
  return n
}

type OcrWorker = { recognize(img: unknown, opts?: unknown, out?: unknown): Promise<{ data: { blocks: OcrBlock[] | null } }>; terminate(): Promise<unknown> }
type OcrBlock = { paragraphs: { lines: { words: { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }[] }[] }[] }
let worker: Promise<OcrWorker | null> | null = null
function ocrWorker() {
  worker ??= (async () => {
    try {
      const { createWorker } = await import('tesseract.js')
      return await createWorker('eng') as unknown as OcrWorker
    } catch { worker = null; return null }
  })()
  return worker
}

// Words on a picture with their boxes, in the picture's own pixels. OCR runs in the browser (tesseract.js).
export async function readWords(source: HTMLCanvasElement | ImageBitmap): Promise<Word[] | null> {
  const w = await ocrWorker()
  if (!w) return null
  // OCR is slow on very large pictures and gains nothing past ~2400 px.
  const scale = Math.min(1, 2400 / Math.max(source.width, source.height))
  const c = document.createElement('canvas')
  c.width = Math.round(source.width * scale); c.height = Math.round(source.height * scale)
  c.getContext('2d')!.drawImage(source, 0, 0, c.width, c.height)
  try {
    const { data } = await w.recognize(c, {}, { blocks: true, text: false })
    const out: Word[] = []
    for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) for (const word of l.words) {
      const t = word.text.trim()
      if (!t) continue
      out.push({ text: t, confidence: word.confidence, box: { x: word.bbox.x0 / scale, y: word.bbox.y0 / scale, w: (word.bbox.x1 - word.bbox.x0) / scale, h: (word.bbox.y1 - word.bbox.y0) / scale } })
    }
    return out
  } catch { return null }
}

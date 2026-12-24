// A raw look through the bytes of a PDF (an Illustrator .ait with its PDF part, or an InDesign PDF export) for what
// pdf.js does not report: every embedded image with its color space (hidden and unused ones too), spot colors used
// in the artwork, and Illustrator's own data (layers with their visibility, and raster images in each layer).
// Image dictionaries always sit uncompressed in the file; color spaces may sit in compressed object streams, which
// are opened with the browser's DecompressionStream.

export type RawImage = { obj: number; width: number; height: number; color: 'RGB' | 'CMYK' | 'Gray' | 'Spot' | 'Other' }
export type AiLayer = { name: string; visible: boolean; printable: boolean; depth: number }
export type AiRaster = { layer: string; hidden: boolean; width: number; height: number; ppi: number | null }
export type PdfScan = {
  images: RawImage[] // embedded images, without masks and thumbnails
  spots: string[] // spot color names used in the artwork
  ai: { layers: AiLayer[]; rasters: AiRaster[]; placed: number } | null // Illustrator's own data, when it could be read
}

const CHUNK = 16 * 1024 * 1024, OVERLAP = 64 * 1024
const MAX_SCAN = 600 * 1024 * 1024
const dec = new TextDecoder('latin1')

function* chunks(bytes: Uint8Array) {
  const end = Math.min(bytes.length, MAX_SCAN)
  // last: no later chunk, so a match in the overlap belongs to this one.
  for (let at = 0; at < end; at += CHUNK) yield { at, last: at + CHUNK >= end, text: dec.decode(bytes.subarray(at, Math.min(end, at + CHUNK + OVERLAP))) }
}

const unhex = (n: string) => n.replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
const PROCESS = new Set(['All', 'None', 'Cyan', 'Magenta', 'Yellow', 'Black'])

async function inflate(data: Uint8Array): Promise<Uint8Array | null> {
  for (const format of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(format)
      const out = new Blob([data as BlobPart]).stream().pipeThrough(ds)
      return new Uint8Array(await new Response(out).arrayBuffer())
    } catch { /* try the next format */ }
  }
  return null
}

// The raw data of a stream that starts right after "stream" at byte offset `at`.
function streamData(bytes: Uint8Array, at: number, length: number | null): Uint8Array {
  let s = at
  if (bytes[s] === 0x0d) s++
  if (bytes[s] === 0x0a) s++
  if (length && length > 0 && s + length <= bytes.length) return bytes.subarray(s, s + length)
  // Length missing or indirect: up to "endstream".
  const max = Math.min(bytes.length, s + 64 * 1024 * 1024)
  const text = dec.decode(bytes.subarray(s, Math.min(max, s + 8 * 1024 * 1024)))
  const e = text.indexOf('endstream')
  return bytes.subarray(s, e >= 0 ? s + e : Math.min(max, s + text.length))
}

export async function scanPdf(bytes: Uint8Array): Promise<PdfScan> {
  const imageDicts: { obj: number; dict: string }[] = []
  const masks = new Set<number>()
  const spots = new Set<string>()
  const objText = new Map<number, string>() // small objects that color spaces may point to
  const objStreams: { at: number; length: number | null; filter: boolean; first: number }[] = []
  const aiParts: { n: number; at: number; length: number | null; filter: boolean }[] = []
  const aiRefs = new Map<number, number>() // AIPrivateData index -> object number

  const collectSpots = (t: string) => {
    for (const m of t.matchAll(/\/Separation\s*\/([^\s/[\]()<>{}]+)/g)) { const n = unhex(m[1]); if (!PROCESS.has(n)) spots.add(n) }
    for (const m of t.matchAll(/\/DeviceN\s*\[([^\]]*)\]/g)) for (const n of m[1].matchAll(/\/([^\s/[\]()<>{}]+)/g)) { const s = unhex(n[1]); if (!PROCESS.has(s)) spots.add(s) }
  }

  for (const { at, text } of chunks(bytes)) {
    collectSpots(text)
    for (const m of text.matchAll(/\/(?:SMask|Mask|Thumb)\s+(\d+)\s+\d+\s+R/g)) masks.add(Number(m[1]))
    for (const m of text.matchAll(/\/AIPrivateData(\d+)\s+(\d+)\s+\d+\s+R/g)) aiRefs.set(Number(m[1]), Number(m[2]))
    // Objects: "12 0 obj << ... >> stream" or small non-stream objects.
    for (const m of text.matchAll(/(?<!\d)(\d+)\s+\d+\s+obj\b\s*([\s\S]{0,6000}?)(\bstream\b|\bendobj\b)/g)) {
      const obj = Number(m[1]), body = m[2]
      const offset = at + (m.index ?? 0) + m[0].length
      if ((m.index ?? 0) >= CHUNK && at + CHUNK < Math.min(bytes.length, MAX_SCAN)) continue // counted in the next chunk
      if (m[3] === 'stream') {
        if (/\/Subtype\s*\/Image\b/.test(body)) imageDicts.push({ obj, dict: body })
        else if (/\/Type\s*\/ObjStm\b/.test(body)) objStreams.push({ at: offset, length: Number(body.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/)?.[1]) || null, filter: /FlateDecode/.test(body), first: Number(body.match(/\/First\s+(\d+)/)?.[1] ?? 0) })
        if (/\/N\s+[134]\b/.test(body) && body.length < 2000) objText.set(obj, body)
        aiParts.push({ n: obj, at: offset, length: Number(body.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/)?.[1]) || null, filter: /FlateDecode/.test(body) })
      } else if (body.length < 2000) objText.set(obj, body)
    }
  }

  // Compressed object streams: spot colors and color space objects inside.
  let inflated = 0
  for (const os of objStreams.slice(0, 400)) {
    if (inflated > 80 * 1024 * 1024) break
    const raw = streamData(bytes, os.at, os.length)
    const data = os.filter ? await inflate(raw) : raw
    if (!data) continue
    inflated += data.length
    const t = dec.decode(data)
    collectSpots(t)
    for (const m of t.matchAll(/\/(?:SMask|Mask|Thumb)\s+(\d+)\s+\d+\s+R/g)) masks.add(Number(m[1]))
    for (const m of t.matchAll(/\/AIPrivateData(\d+)\s+(\d+)\s+\d+\s+R/g)) aiRefs.set(Number(m[1]), Number(m[2]))
    // Header: pairs of "object number, offset" before the first object.
    const head = t.slice(0, 20000).match(/^\s*((?:\d+\s+\d+\s+)+)/)?.[1]
    if (head) {
      const nums = head.trim().split(/\s+/).map(Number)
      const first = os.first
      for (let i = 0; i + 1 < nums.length; i += 2) {
        const start = first + nums[i + 1], end = i + 3 < nums.length ? first + nums[i + 3] : start + 2000
        const body = t.slice(start, Math.min(end, start + 2000))
        if (body) objText.set(nums[i], body)
      }
    }
  }

  const colorOf = (cs: string, depth = 0): RawImage['color'] => {
    cs = cs.trim()
    if (depth > 3) return 'Other'
    const ref = cs.match(/^(\d+)\s+\d+\s+R/)
    if (ref) { const t = objText.get(Number(ref[1])); return t ? colorOf(t.trim().startsWith('<<') ? `/ICC${t}` : t, depth + 1) : 'Other' }
    if (/^\/ICC/.test(cs)) { const n = cs.match(/\/N\s+(\d)/)?.[1]; return n === '4' ? 'CMYK' : n === '1' ? 'Gray' : n === '3' ? 'RGB' : 'Other' }
    if (/DeviceRGB|CalRGB/.test(cs.slice(0, 30))) return 'RGB'
    if (/DeviceCMYK/.test(cs.slice(0, 30))) return 'CMYK'
    if (/DeviceGray|CalGray/.test(cs.slice(0, 30))) return 'Gray'
    if (/Separation|DeviceN/.test(cs.slice(0, 30))) return 'Spot'
    const icc = cs.match(/^\[\s*\/ICCBased\s+(\d+)\s+\d+\s+R/)
    if (icc) { const t = objText.get(Number(icc[1])); const n = t?.match(/\/N\s+(\d)/)?.[1]; return n === '4' ? 'CMYK' : n === '1' ? 'Gray' : n === '3' ? 'RGB' : 'Other' }
    const indexed = cs.match(/^\[\s*\/Indexed\s+((?:\/\w+)|(?:\d+\s+\d+\s+R)|(?:\[[^\]]*\]))/)
    if (indexed) return colorOf(indexed[1], depth + 1)
    return 'Other'
  }
  const images: RawImage[] = []
  for (const { obj, dict } of imageDicts) {
    if (masks.has(obj) || /\/ImageMask\s+true/.test(dict)) continue
    const width = Number(dict.match(/\/Width\s+(\d+)/)?.[1] ?? 0), height = Number(dict.match(/\/Height\s+(\d+)/)?.[1] ?? 0)
    if (!width || !height || (width <= 8 && height <= 8)) continue
    const cs = dict.match(/\/ColorSpace\s*((?:\/\w+)|(?:\d+\s+\d+\s+R)|(?:\[[^\]]*\]))/)?.[1] ?? ''
    images.push({ obj, width, height, color: cs ? colorOf(cs) : 'Other' })
  }

  // Illustrator's own data: the AIPrivateData streams in order, joined, then inflated when compressed.
  let ai: PdfScan['ai'] = null
  if (aiRefs.size) {
    try {
      const parts: Uint8Array[] = []
      for (const [, obj] of [...aiRefs].sort((a, b) => a[0] - b[0])) {
        const p = aiParts.find(x => x.n === obj)
        if (!p) continue
        const raw = streamData(bytes, p.at, p.length)
        const data = p.filter ? await inflate(raw) : raw
        if (data) parts.push(data)
      }
      let all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
      let o = 0
      for (const p of parts) { all.set(p, o); o += p.length }
      const head = dec.decode(all.subarray(0, 64))
      const marker = head.match(/%AI\d+_CompressedData/)
      if (marker) {
        const inner = await inflate(all.subarray(head.indexOf(marker[0]) + marker[0].length))
        if (inner) all = inner
      }
      ai = readAiData(all)
    } catch { ai = null }
  }
  return { images, spots: [...spots], ai }
}

// Illustrator's native data (PostScript-like text): layers ("Lb" with the visibility flags, "Ln" with the name, "LB"
// ends a layer) and raster images ("XI" with their size and transform).
export function readAiData(data: Uint8Array): PdfScan['ai'] {
  const layers: AiLayer[] = [], rasters: AiRaster[] = []
  const stack: AiLayer[] = []
  let placed = 0
  for (const { text, last } of chunks(data)) {
    const re = /(%AI5_BeginLayer)|(?:^|\n)\s*([01])\s+([01])\s+([01])\s+([01])\s+(?:[-\d]+\s+){6,8}Lb\b|\(((?:\\\)|[^)])*)\)\s+Ln\b|(%AI5_EndLayer)|\[\s*([-\d.e]+)\s+([-\d.e]+)\s+([-\d.e]+)\s+([-\d.e]+)\s+[-\d.e]+\s+[-\d.e]+\s*\]\s+[-\d.e]+\s+[-\d.e]+\s+[-\d.e]+\s+[-\d.e]+\s+(\d+)\s+(\d+)\s+\d+\s+\d+\s+\d+\s+\d+\s+\d+\s+\d+\s+XI\b|(%AI5_File:|%%BeginPlacedRaster|\bXG\b)/g
    for (const m of text.matchAll(re)) {
      if (!last && (m.index ?? 0) >= CHUNK) break
      if (m[2] !== undefined) {
        const l: AiLayer = { name: '', visible: m[2] === '1', printable: m[4] === '1', depth: stack.length }
        layers.push(l); stack.push(l)
      } else if (m[6] !== undefined) {
        const l = stack[stack.length - 1]
        if (l && !l.name) l.name = m[6].replace(/\\\)/g, ')')
      } else if (m[7]) stack.pop()
      else if (m[12] !== undefined) {
        const a = Number(m[8]), b = Number(m[9])
        const ptPerPx = Math.hypot(a, b)
        const hidden = stack.some(l => !l.visible)
        rasters.push({ layer: stack.map(l => l.name).filter(Boolean).join(' / ') || 'Layer', hidden, width: Number(m[12]), height: Number(m[13]), ppi: ptPerPx > 0 ? 72 / ptPerPx : null })
      } else if (m[14]) placed++
    }
  }
  return layers.length || rasters.length ? { layers, rasters, placed } : null
}

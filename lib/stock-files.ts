// Browser-side helpers for Adobe Stock template folders: read a template's page size and page count,
// and write title / keywords / comments into the files without re-encoding them.
// Template files: Illustrator (.ait, .ai), InDesign (.indt, .indd) and Photoshop (.psdt, .psd).
// All three keep their metadata in an XMP packet, so one writer serves them all.
export const TEMPLATE_EXT = /\.(ait|ai|indt|indd|psdt|psd|psb)$/i
import { Decompress as Zstd } from 'fzstd' // Illustrator 2024+ keeps its document data Zstandard-compressed
import { fromPoints, isA4, sizeText, unitForPoints } from './print-size'
import { adler32, indesignPages, indesignPageSize, indesignXmp, isIndesignFile } from './indesign'

const enc = new TextEncoder()
const utf8 = new TextDecoder('utf-8')
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function indexOf(hay: Uint8Array, needle: Uint8Array, from = 0) {
  const first = needle[0], last = hay.length - needle.length
  outer: for (let i = hay.indexOf(first, from); i !== -1 && i <= last; i = hay.indexOf(first, i + 1)) {
    for (let j = 1; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer
    return i
  }
  return -1
}

// Every XMP packet in the file, with its byte range. A database or a compressed part of a file can hold the
// beginning of a packet without its end: such a beginning is skipped, so a packet never spans binary data (the end
// is always matched with the nearest beginning before it), and a packet that isn't clean text is not one at all.
const strict = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
function packets(bytes: Uint8Array) {
  const begin = enc.encode('<?xpacket begin='), endTag = enc.encode('<?xpacket end=')
  const out: { start: number; end: number; text: string }[] = []
  for (let i = indexOf(bytes, begin); i !== -1;) {
    const e = indexOf(bytes, endTag, i)
    if (e === -1) break
    for (let next = indexOf(bytes, begin, i + 1); next !== -1 && next < e; next = indexOf(bytes, begin, i + 1)) i = next
    const close = bytes.indexOf(0x3e, e) // the ">" of <?xpacket end="w"?>
    if (close === -1) break
    const text = close - e < 40 ? cleanText(bytes.subarray(i, close + 1)) : null
    if (text !== null) out.push({ start: i, end: close + 1, text })
    i = indexOf(bytes, begin, close)
  }
  return out
}
// The bytes as text, or null when they are not plain UTF-8 text (writing them back would then change them).
function cleanText(b: Uint8Array): string | null {
  try { const t = strict.decode(b); return /[\0-\x08\x0b\x0c\x0e-\x1f]/.test(t) ? null : t } catch { return null }
}
// The app that made each kind of template file, as it appears in xmp:CreatorTool.
const APP: [RegExp, RegExp][] = [[/\.(ait|ai)$/i, /illustrator/i], [/\.(indt|indd)$/i, /indesign/i], [/\.(psdt|psd|psb)$/i, /photoshop/i]]
const hasPages = (t: string) => /xmpTPg:NPages/.test(t)
const dateOf = (t: string) => Date.parse(t.match(/xmp:MetadataDate(?:>|=")\s*([^<"]+)/)?.[1] ?? t.match(/xmp:ModifyDate(?:>|=")\s*([^<"]+)/)?.[1] ?? '') || 0
// The document's own XMP packet. A template can hold many packets: InDesign and Illustrator keep a copy of
// the XMP of every placed or embedded graphic (another .ai, a PDF, a photo) next to the document's own one.
// Taking the first packet that looked right picked up a placed graphic's size and page count, so instead every
// packet is scored: made by the right app, has page info, and the newest (a placed file is always older than
// the document it was placed in).
// A packet is also known to be a placed file when the document's packet lists it as an ingredient
// (xmpMM:Ingredients / xmpMM:Manifest): such packets are never the document itself.
const docId = (t: string) => t.match(/xmpMM:DocumentID(?:>|=")\s*([^<"]+)/)?.[1]?.trim() ?? ''
const listedIds = (t: string) => new Set([...t.matchAll(/stRef:documentID(?:>|=")\s*([^<"]+)/g)].map(m => m[1].trim()))
const mainPacket = (bytes: Uint8Array, name = '') => {
  // InDesign says itself where the document's packet is.
  const own = indesignXmp(bytes), ownText = own && cleanText(bytes.subarray(own.start, own.end))
  if (own && ownText) return { start: own.start, end: own.end, text: ownText }
  let all = packets(bytes).filter(p => /<x:xmpmeta/.test(p.text))
  if (!all.length) return null
  const lists = all.map(p => ({ id: docId(p.text), refs: listedIds(p.text) }))
  const notPlaced = all.filter((p, i) => { const id = lists[i].id; return !id || !lists.some((o, j) => j !== i && o.id !== id && o.refs.has(id)) })
  if (notPlaced.length) all = notPlaced
  const app = APP.find(([ext]) => ext.test(name))?.[1]
  const creator = (t: string) => t.match(/xmp:CreatorTool(?:>|=")\s*([^<"]+)/)?.[1] ?? ''
  const score = (t: string) => (app && app.test(creator(t)) ? 4 : 0) + (hasPages(t) ? 2 : 0) + (/xmpTPg:MaxPageSize/.test(t) ? 1 : 0)
  return all.reduce((best, p) => {
    const a = score(p.text), b = score(best.text)
    return a > b || (a === b && dateOf(p.text) >= dateOf(best.text)) ? p : best
  })
}

export type ArtInfo = { width: number; height: number; unit: string; pages: number; sizes?: string[]; unsure?: boolean } // unsure: the page count should be looked at by a person
// Photoshop files start with 8BPS and carry the canvas size in the header: height then width, big-endian.
function readPsdHeader(b: Uint8Array): ArtInfo | null {
  if (b.length < 26 || b[0] !== 0x38 || b[1] !== 0x42 || b[2] !== 0x50 || b[3] !== 0x53) return null
  const dv = new DataView(b.buffer, b.byteOffset, 26)
  const version = dv.getUint16(4)
  if (version !== 1 && version !== 2) return null
  return { height: dv.getUint32(14), width: dv.getUint32(18), unit: 'px', pages: 0 }
}
// Photoshop artboards. Each artboard is a layer group that carries an "artb" (or "artd" / "abdd") block in its
// layer info: a descriptor whose artboardRect holds Top, Left, Btom and Rght in pixels. The header only gives
// the whole canvas, which is bigger than the artboards, so artboards win when the file has them.
// Smart objects keep a full copy of the placed file (with its own artboards) in "lnk2" / "lnkD" / "lnk3" / "lnkE"
// blocks: those parts are skipped, and an artboard found twice (same rectangle) counts once.
const LONG_KEYS = new Set(['LMsk', 'Lr16', 'Lr32', 'Layr', 'Mt16', 'Mt32', 'Mtrn', 'Alph', 'FMsk', 'lnk2', 'FEid', 'FXid', 'PxSD'])
function psdEmbeddedRanges(b: Uint8Array): [number, number][] {
  const out: [number, number][] = []
  try {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
    const psb = dv.getUint16(4) === 2
    let o = 26
    o += 4 + dv.getUint32(o) // color mode data
    o += 4 + dv.getUint32(o) // image resources
    const lmLen = psb ? Number(dv.getBigUint64(o)) : dv.getUint32(o); o += psb ? 8 : 4
    const lmEnd = Math.min(b.length, o + lmLen)
    const liLen = psb ? Number(dv.getBigUint64(o)) : dv.getUint32(o); o += (psb ? 8 : 4) + liLen
    if (o + 4 <= lmEnd) o += 4 + dv.getUint32(o) // global layer mask info
    while (o + 12 <= lmEnd) {
      const sig = String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3])
      if (sig !== '8BIM' && sig !== '8B64') { o++; continue }
      const key = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7])
      const long = psb && LONG_KEYS.has(key)
      const len = long ? Number(dv.getBigUint64(o + 8)) : dv.getUint32(o + 8)
      const dataStart = o + 8 + (long ? 8 : 4)
      if (/^lnk[2DE3]$/.test(key)) out.push([o, dataStart + len])
      o = dataStart + len
    }
  } catch { /* an unusual file: nothing is skipped */ }
  return out
}
function readPsdArtboards(b: Uint8Array): [number, number][] {
  const found = new Map<string, [number, number]>()
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const rectKey = enc.encode('artboardRect')
  const skip = psdEmbeddedRanges(b)
  const inside = (i: number) => skip.some(([a, z]) => i >= a && i < z)
  for (const key of ['8BIMartb', '8BIMartd', '8BIMabdd']) {
    const sig = enc.encode(key)
    for (let i = indexOf(b, sig); i !== -1; i = indexOf(b, sig, i + 8)) {
      if (inside(i)) continue
      const len = i + 12 <= b.length ? dv.getUint32(i + 8) : 0
      const end = Math.min(b.length, i + 12 + len)
      const r = indexOf(b.subarray(i + 12, end), rectKey)
      if (r === -1) continue
      const rect = readRect(dv, i + 12 + r + rectKey.length, end)
      if (rect) found.set(rect.join(','), [Math.abs(rect[3] - rect[1]), Math.abs(rect[2] - rect[0])])
    }
    if (found.size) break // one kind of block per file; never count the same artboard twice
  }
  return [...found.values()].filter(([w, h]) => w > 0 && h > 0)
}
// Reads the Objc after "artboardRect": unicode name, class id, item count, then items (key, type, value).
// Returns Top, Left, Btom, Rght.
function readRect(dv: DataView, at: number, end: number): [number, number, number, number] | null {
  try {
    if (at + 4 > end || String.fromCharCode(...new Uint8Array(dv.buffer, dv.byteOffset + at, 4)) !== 'Objc') return null
    let o = at + 4
    o += 4 + dv.getUint32(o) * 2 // name
    const cls = dv.getUint32(o); o += 4 + (cls || 4) // class id
    const count = dv.getUint32(o); o += 4
    const v: Record<string, number> = {}
    for (let n = 0; n < count && o < end; n++) {
      const kl = dv.getUint32(o); o += 4
      const k = String.fromCharCode(...new Uint8Array(dv.buffer, dv.byteOffset + o, kl || 4)); o += kl || 4
      const type = String.fromCharCode(...new Uint8Array(dv.buffer, dv.byteOffset + o, 4)); o += 4
      if (type === 'doub') { v[k.trim()] = dv.getFloat64(o); o += 8 }
      else if (type === 'UntF') { v[k.trim()] = dv.getFloat64(o + 4); o += 12 }
      else if (type === 'long') { v[k.trim()] = dv.getInt32(o); o += 4 }
      else return null
    }
    const r: [number, number, number, number] = [v.Top ?? 0, v.Left ?? 0, v.Btom ?? 0, v.Rght ?? 0]
    return r[3] !== r[1] && r[2] !== r[0] ? r : null
  } catch { return null }
}

// ---- Illustrator's own document data. A .ai/.ait file is a PDF on the outside, but the PDF part only holds
// what "Create PDF Compatible File" saved (often just the first artboard), and the XMP page count is often 1.
// The real list of artboards is in Illustrator's private data (the AIPrivateData streams): Zstandard-compressed
// since Illustrator 2024 ("%AI24_ZStandard_Data"), zlib before ("%AI12_CompressedData"), or plain text.
// Decompresses as much as it can: a damaged or padded end never throws away everything before it.
async function inflate(data: Uint8Array, format: 'deflate' | 'deflate-raw' = 'deflate'): Promise<Uint8Array | null> {
  const parts: Uint8Array[] = []
  try {
    const reader = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream(format)).getReader()
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value) }
  } catch { /* keep what came out before the error */ }
  return parts.length ? concat(...parts) : null
}
function unzstd(data: Uint8Array): Uint8Array | null {
  const parts: Uint8Array[] = []
  try { const d = new Zstd((chunk: Uint8Array) => { parts.push(chunk) }); d.push(data, true) } catch { /* keep what came out */ }
  return parts.length ? concat(...parts) : null
}
const latin1 = (b: Uint8Array) => new TextDecoder('latin1').decode(b)
type PdfStream = { num: number; dict: string; start: number; end: number }
// Every stream object in the PDF part, by object number (the last copy of an object wins).
function pdfStreams(bytes: Uint8Array, text: string) {
  const map = new Map<number, PdfStream>()
  const re = /(?:^|[\r\n\s>])(\d+)\s+(\d+)\s+obj\b/g
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const at = m.index + m[0].length
    const s0 = text.indexOf('stream', at)
    const next = text.indexOf(' obj', at)
    if (s0 === -1 || (next !== -1 && next < s0 && text.indexOf('endobj', at) < s0)) continue
    const dict = text.slice(at, s0)
    if (dict.length > 4000 || dict.includes('endobj')) continue
    let start = s0 + 6
    if (text[start] === '\r') start++
    if (text[start] === '\n') start++
    const direct = dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/)
    let end = direct ? start + Number(direct[1]) : -1
    if (end <= start || end > bytes.length || !/^\s*endstream/.test(text.slice(end, end + 20))) end = text.indexOf('endstream', start)
    if (end <= start) continue
    map.set(Number(m[1]), { num: Number(m[1]), dict, start, end })
    re.lastIndex = end
  }
  return map
}
async function streamData(bytes: Uint8Array, s: PdfStream) {
  let data: Uint8Array | null = bytes.subarray(s.start, s.end)
  if (/\/FlateDecode/.test(s.dict)) data = await inflate(data)
  return data
}
async function aiPrivateText(bytes: Uint8Array): Promise<string | null> {
  const text = latin1(bytes)
  const streams = pdfStreams(bytes, text)
  // Where Illustrator's data lives: the AIPrivateData1..N references, written in the open or inside a
  // compressed object stream (files saved with PDF object compression).
  const refs = new Map<number, number>()
  const findRefs = (t: string) => { for (const m of t.matchAll(/\/AIPrivateData(\d+)\s+(\d+)\s+\d+\s+R/g)) refs.set(Number(m[1]), Number(m[2])) }
  findRefs(text)
  if (!refs.size) for (const s of streams.values()) if (/\/ObjStm/.test(s.dict)) { const d = await streamData(bytes, s); if (d) findRefs(latin1(d)) }
  let chunks: PdfStream[] = []
  if (refs.size) chunks = [...refs.keys()].sort((a, b) => a - b).map(k => streams.get(refs.get(k)!)).filter((s): s is PdfStream => !!s)
  // No references at all: start at the stream that begins with Illustrator's marker and take the streams that follow it.
  if (!chunks.length) {
    const nums = [...streams.keys()].sort((a, b) => a - b)
    for (const n of nums) {
      const d = await streamData(bytes, streams.get(n)!)
      if (!d || !/^%AI(24_ZStandard_Data|12_CompressedData|5_|3_|\d+_)/.test(latin1(d.subarray(0, 24)))) continue
      const shape = streams.get(n)!.dict.replace(/\d+/g, '#')
      chunks = [streams.get(n)!]
      for (let k = n + 1; streams.has(k) && streams.get(k)!.dict.replace(/\d+/g, '#') === shape; k++) chunks.push(streams.get(k)!)
      break
    }
  }
  if (!chunks.length) return null
  const parts: Uint8Array[] = []
  for (const c of chunks) { const d = await streamData(bytes, c); if (d) parts.push(d) }
  const all = concat(...parts)
  const head = latin1(all.subarray(0, 20))
  if (head === '%AI24_ZStandard_Data') { const out = unzstd(all.subarray(20)); return out ? latin1(out) : null }
  if (head === '%AI12_CompressedData') {
    const body = all.subarray(20)
    const out = await inflate(body) ?? await inflate(body, 'deflate-raw')
    return out ? latin1(out) : null
  }
  return latin1(all)
}
// Each artboard is a dictionary with PositionPoint1 (top left) and PositionPoint2 (bottom right), in points.
// Older Illustrator versions write the same keys; only the point type name changes (RealPoint...).
function aiArtboards(t: string): [number, number][] {
  const end = t.lastIndexOf('(ArtboardArray)')
  const area = end === -1 ? t : t.slice(0, end)
  const out: [number, number][] = []
  const re = /([-\d.eE]+)\s+([-\d.eE]+)\s+\/RealPoint\w*\s*(?:%_)?\s*\(PositionPoint1\)/g
  for (const m of area.matchAll(re)) {
    const from = m.index! + m[0].length
    const close = area.indexOf('%_; ,', from)
    const dict = area.slice(from, close === -1 ? from + 2000 : close)
    const p2 = dict.match(/([-\d.eE]+)\s+([-\d.eE]+)\s+\/RealPoint\w*\s*(?:%_)?\s*\(PositionPoint2\)/)
    if (!p2) continue
    const near = area.slice(Math.max(0, m.index! - 400), m.index!) + dict
    if (!/Artboard|\(Name\)|\(PAR\)/.test(near)) continue
    const w = Math.abs(Number(p2[1]) - Number(m[1])), h = Math.abs(Number(p2[2]) - Number(m[2]))
    if (w > 0 && h > 0) out.push([w, h])
  }
  if (out.length) return out
  // Sizes not readable: at least count the artboards by their IDs.
  const ids = new Set([...t.matchAll(/\(([0-9a-f-]{36})\)\s*\/String\s*(?:%_)?\s*\(ArtboardUUID\)/gi)].map(m => m[1]))
  return [...ids].map(() => [0, 0] as [number, number])
}
const sizeList = (boxes: [number, number][]) => [...new Set(boxes.map(b => `${Math.round(b[0])} x ${Math.round(b[1])}`))]
// Artboard or page sizes measured in points: written in the unit the document was made in, so a print
// template reads "210 x 297 mm" (A4) and a web template "1080 x 1080 px" (see lib/print-size.ts).
function pointsInfo(boxes: [number, number][], hint?: string, pages = boxes.length): ArtInfo {
  const unit = unitForPoints(boxes[0][0], boxes[0][1], hint)
  const sizes = [...new Set(boxes.map(b => `${fromPoints(b[0], unit)} x ${fromPoints(b[1], unit)}`))]
  return { width: fromPoints(boxes[0][0], unit), height: fromPoints(boxes[0][1], unit), unit, pages, ...(sizes.length > 1 ? { sizes } : {}) }
}

const UNITS: Record<string, string> = { pixels: 'px', points: 'px', picas: 'px', millimeters: 'mm', centimeters: 'cm', inches: 'in' }

// Page size and count. Illustrator and InDesign record both in the file's XMP (xmpTPg:MaxPageSize,
// xmpTPg:NPages); Photoshop keeps the canvas size in its own header. For Illustrator the PDF part also lists
// every artboard, which shows when artboards have different sizes (MaxPageSize alone would mix the widest
// width with the tallest height). InDesign files are not PDFs, so they never fall back to scanning for PDF
// boxes: those would belong to placed graphics, not the document.
export async function readArtInfo(bytes: Uint8Array, name = ''): Promise<ArtInfo | null> {
  const psd = readPsdHeader(bytes)
  const p = mainPacket(bytes, name)
  if (psd) {
    const boards = readPsdArtboards(bytes)
    if (!boards.length) return { ...psd, pages: 1 }
    const sizes = sizeList(boards)
    return { width: boards[0][0], height: boards[0][1], unit: 'px', pages: boards.length, ...(sizes.length > 1 ? { sizes } : {}) }
  }
  const isIndesign = /\.(indt|indd)$/i.test(name) || isIndesignFile(bytes)
  let fromXmp: ArtInfo | null = null
  if (p && hasPages(p.text)) {
    const pages = Number(p.text.match(/xmpTPg:NPages(?:>|=")\s*(\d+)/)?.[1] ?? 0)
    const box = p.text.match(/xmpTPg:MaxPageSize[\s\S]*?(?:<\/xmpTPg:MaxPageSize>|\/>)/)?.[0] ?? ''
    const pick = (k: string) => box.match(new RegExp(`stDim:${k}(?:>|=")\\s*([^<"]+)`))?.[1]?.trim()
    let w = Number(pick('w')), h = Number(pick('h'))
    const unitName = (pick('unit') ?? 'Pixels').toLowerCase()
    if (unitName === 'picas') { w *= 12; h *= 12 }
    if (pages && w && h) fromXmp = unitName === 'points' || unitName === 'picas' ? pointsInfo([[w, h]], undefined, pages) : { width: w, height: h, unit: UNITS[unitName] ?? 'px', pages }
  }
  if (isIndesign) {
    if (fromXmp) return fromXmp
    // Not in the XMP (the usual case for .indt/.indd): the pages of the document itself, counted and measured.
    const doc = indesignPages(bytes)
    if (doc) return { ...pointsInfo(doc.sizes, undefined, doc.count), ...(doc.sure ? {} : { unsure: true }) }
    const page = indesignPageSize(bytes)
    return page ? pointsInfo([page], undefined, 0) : null
  }
  // A print unit named in the XMP (the document's rulers) decides the unit for the artboard sizes below.
  const hint = fromXmp && fromXmp.unit !== 'px' ? fromXmp.unit : undefined
  // Illustrator: the artboard list in its own data is the most reliable source of the count and sizes.
  if (/\.(ait|ai)$/i.test(name) || /%AI\d+_|AIPrivateData/.test(new TextDecoder('latin1').decode(bytes.subarray(0, 4096)))) {
    const text = await aiPrivateText(bytes)
    const boards = text ? aiArtboards(text) : []
    if (boards.length && boards[0][0] > 0) return pointsInfo(boards, hint)
    // Count known but sizes not: the size comes from the XMP or the PDF part.
    if (boards.length) {
      const first = fromXmp ?? (() => { const b = pdfPageBoxes(bytes)[0]; return b ? pointsInfo([b], hint, 1) : null })()
      if (first) return { ...first, pages: boards.length }
    }
  }
  const boxes = pdfPageBoxes(bytes)
  // Mixed artboard sizes: list each size once, in the order the artboards appear.
  if (boxes.length > 1 && (!fromXmp || boxes.length === fromXmp.pages)) {
    const info = pointsInfo(boxes, hint)
    if (info.sizes) return info
  }
  if (fromXmp) return fromXmp
  if (!boxes.length) return null
  return pointsInfo(boxes.slice(0, 1), hint, boxes.length)
}
// Width and height in points of each PDF page, using the artboard box (pointsInfo picks px, mm or in).
function pdfPageBoxes(bytes: Uint8Array): [number, number][] {
  const text = new TextDecoder('latin1').decode(bytes)
  // Keyed by object number: a file saved more than once keeps older copies of a page object, and only the
  // last copy counts. Without this, one artboard could be counted twice.
  const pages = new Map<string, [number, number]>()
  const re = /\/Type\s*\/Page(?![s\w])/g
  for (let m = re.exec(text); m; m = re.exec(text)) {
    // The page object's own dictionary: from the "obj" before it to the "endobj" after it.
    const start = text.lastIndexOf(' obj', m.index), end = text.indexOf('endobj', m.index)
    const dict = text.slice(start === -1 ? m.index : start, end === -1 ? m.index + 2000 : end)
    const id = start === -1 ? `@${m.index}` : (text.slice(Math.max(0, start - 20), start).match(/(\d+)\s+(\d+)\s*$/)?.slice(1).join(' ') ?? `@${m.index}`)
    // TrimBox is the artboard when the file has bleed (MediaBox then includes the bleed); otherwise MediaBox.
    const box = (k: string) => dict.match(new RegExp(`/${k}\\s*\\[\\s*([-\\d.]+)\\s+([-\\d.]+)\\s+([-\\d.]+)\\s+([-\\d.]+)\\s*\\]`))
    const b = box('TrimBox') ?? box('MediaBox')
    if (b) { pages.set(id, [Math.abs(Number(b[3]) - Number(b[1])), Math.abs(Number(b[4]) - Number(b[2]))]) }
  }
  return [...pages.values()]
}
// Pixels are whole numbers; print units (mm, cm, in) keep two decimals.
export const describeArt = (a: ArtInfo) => {
  // Several artboard sizes: "210 x 297 / 100 x 150 mm", with an A4 one written as A4.
  const many = a.sizes?.map(s => { const [w, h] = s.split(' x ').map(Number); return isA4(w, h, a.unit) ? 'A4' : s })
  const list = many && [...new Set(many)]
  const size = !list?.length ? sizeText(a.width, a.height, a.unit) : list.every(s => s === 'A4') ? 'A4'
    : list[list.length - 1] === 'A4' ? list.map(s => s === 'A4' ? s : `${s} ${a.unit}`).join(' / ') : `${list.join(' / ')} ${a.unit}`
  return a.pages ? `${size}, ${a.pages} ${a.pages === 1 ? 'Page' : 'Pages'}` : size
}

const dcBlock = (title: string, keywords: string[], comment?: string) =>
  `<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"${comment ? ' xmlns:exif="http://ns.adobe.com/exif/1.0/"' : ''}>` +
  `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${esc(title)}</rdf:li></rdf:Alt></dc:title>` +
  `<dc:subject><rdf:Bag>${keywords.map(k => `<rdf:li>${esc(k)}</rdf:li>`).join('')}</rdf:Bag></dc:subject>` +
  (comment ? `<exif:UserComment><rdf:Alt><rdf:li xml:lang="x-default">${esc(comment)}</rdf:li></rdf:Alt></exif:UserComment>` : '') +
  `</rdf:Description>`

export type TemplateResult = { bytes: Uint8Array; keywords: number }
// Title and keywords into the template's own XMP, in place. The packet keeps its exact byte length
// (Adobe apps leave padding for this), so the rest of the file is untouched: every length and offset
// a PDF, InDesign or Photoshop file records about itself stays correct. If the padding is too small for
// every keyword, fewer keywords are written, but the title always goes in.
// Only the bytes of that one packet change (and, in InDesign files, the packet's checksum). Other packets in the file belong to
// placed graphics inside the design's own data and are never touched. Returns null when the packet can't be
// written safely: the template is then left exactly as it is.
export function writeTemplateMeta(bytes: Uint8Array, title: string, keywords: string[], name = ''): TemplateResult | null {
  keywords = finalTags(keywords)
  title = title.replace(/[\0-\x1f]+/g, ' ').trim()
  const ind = isIndesignFile(bytes) || /\.ind[td]$/i.test(name) ? indesignXmp(bytes) : undefined
  if (ind === null) return null // InDesign, but not built as expected
  const p = mainPacket(bytes, name)
  if (!p || (ind && p.start !== ind.start)) return null
  const closeMeta = p.text.lastIndexOf('</x:xmpmeta>')
  const endMarker = p.text.slice(p.text.lastIndexOf('<?xpacket end'))
  if (closeMeta === -1 || !p.text.includes('</rdf:RDF>')) return null
  const space = (p.end - p.start) - enc.encode(endMarker).length
  // The existing packet with any old title or keywords taken out, ready for the new block.
  const base = p.text.slice(0, closeMeta + '</x:xmpmeta>'.length)
    .replace(/<dc:(title|subject)\b[^>]*\/>/g, '')
    .replace(/<dc:(title|subject)\b[\s\S]*?<\/dc:\1>/g, '')
    .replace(/\sdc:(title|subject)="[^"]*"/g, '')
  const at = base.lastIndexOf('</rdf:RDF>')
  const build = (tight: boolean, n: number) => {
    const head = base.slice(0, at) + dcBlock(title, keywords.slice(0, n)) + base.slice(at)
    return tight ? head.replace(/>\s+</g, '><') : head
  }
  // Most room first: keep the file's own formatting if it fits, then compact it, then drop keywords.
  for (const tight of [false, true]) {
    for (const n of [keywords.length, 40, 30, 20, 10, 5, 0].filter((v, i) => i === 0 || v < keywords.length)) {
      const head = build(tight, n)
      const room = space - enc.encode(head).length
      if (room < 0) continue
      const pad = Array.from({ length: room }, (_, i) => (i % 100 === 99 ? '\n' : ' ')).join('')
      const packet = enc.encode(head + pad + endMarker)
      if (packet.length !== p.end - p.start) continue
      const out = bytes.slice()
      out.set(packet, p.start)
      if (ind) new DataView(out.buffer).setUint32(ind.checksumAt, adler32(out, ind.dataStart, ind.end), true)
      return { bytes: out, keywords: n }
    }
  }
  return null
}

// ---- JPEG: only Tags, Rating and Comments (what Windows shows in Properties > Details).
// Tags are written once, in XMP dc:subject (Windows, Adobe and Lightroom all read it). They are not also put in
// EXIF XPKeywords: apps that add both lists together would otherwise show every tag twice (40 became 80).
// Title and Subject are left empty on purpose: every old EXIF, XMP and IPTC header is removed, so nothing
// from before (an old title, subject or description) is carried over.
const ucs2 = (s: string) => { const b = new Uint8Array(s.length * 2 + 2); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b[i * 2] = c & 255; b[i * 2 + 1] = c >> 8 } return b }
const short = (n: number) => new Uint8Array([n & 255, n >> 8])
export const JPEG_RATING = 5

// How the photo is turned and its print resolution, kept from the old EXIF: without them a phone photo would show
// on its side and a 300 dpi picture would turn into 72 dpi.
type ExifEntry = [number, number, number, Uint8Array]
function keptExif(body: Uint8Array): ExifEntry[] {
  try {
    const t = body.subarray(6), dv = new DataView(t.buffer, t.byteOffset, t.byteLength)
    const le = t[0] === 0x49
    if (dv.getUint16(2, le) !== 42) return []
    const out: ExifEntry[] = [], ifd = dv.getUint32(4, le), n = dv.getUint16(ifd, le)
    for (let k = 0; k < n; k++) {
      const at = ifd + 2 + k * 12, tag = dv.getUint16(at, le), type = dv.getUint16(at + 2, le)
      if ((tag === 0x112 || tag === 0x128) && type === 3) out.push([tag, 3, 1, short(dv.getUint16(at + 8, le))])
      if ((tag === 0x11a || tag === 0x11b) && type === 5) {
        const v = new Uint8Array(8), o = dv.getUint32(at + 8, le), w = new DataView(v.buffer)
        w.setUint32(0, dv.getUint32(o, le), true); w.setUint32(4, dv.getUint32(o + 4, le), true)
        out.push([tag, 5, 1, v])
      }
    }
    return out.sort((a, b) => a[0] - b[0])
  } catch { return [] }
}
function exifSegment(keywords: string[], comment: string, kept: ExifEntry[] = []) {
  const entries: ExifEntry[] = [ // tag, type (1 = BYTE, 3 = SHORT, 5 = RATIONAL), count, value; sorted by tag
    ...kept,
    [0x4746, 3, 1, short(JPEG_RATING)], // Rating → 5 stars
    [0x4749, 3, 1, short(99)], // RatingPercent: Windows' value for 5 stars
    ...(comment ? [[0x9c9c, 1, 0, ucs2(comment)] as [number, number, number, Uint8Array]] : []), // XPComment → Comments
  ]
  const ifdSize = 2 + entries.length * 12 + 4
  let dataLen = 0
  for (const [, , , v] of entries) if (v.length > 4) dataLen += v.length + (v.length & 1)
  const tiff = new Uint8Array(8 + ifdSize + dataLen)
  const dv = new DataView(tiff.buffer)
  tiff.set([0x49, 0x49, 0x2a, 0x00]); dv.setUint32(4, 8, true)
  dv.setUint16(8, entries.length, true)
  let data = 8 + ifdSize
  entries.forEach(([tag, type, count, v], i) => {
    const at = 10 + i * 12
    dv.setUint16(at, tag, true); dv.setUint16(at + 2, type, true); dv.setUint32(at + 4, count || v.length, true)
    if (v.length <= 4) tiff.set(v, at + 8)
    else { dv.setUint32(at + 8, data, true); tiff.set(v, data); data += v.length + (v.length & 1) }
  })
  dv.setUint32(10 + entries.length * 12, 0, true)
  return segment(0xe1, concat(enc.encode('Exif\0\0'), tiff))
}
function xmpSegment(keywords: string[], comment: string) {
  const desc = `<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:MicrosoftPhoto="http://ns.microsoft.com/photo/1.0/" xmlns:exif="http://ns.adobe.com/exif/1.0/">` +
    `<xmp:Rating>${JPEG_RATING}</xmp:Rating><MicrosoftPhoto:Rating>99</MicrosoftPhoto:Rating>` +
    // Tags as one comma-separated entry, so Windows shows "a, b, c" instead of splitting them with semicolons.
    (keywords.length ? `<dc:subject><rdf:Bag><rdf:li>${esc(keywords.join(', '))}</rdf:li></rdf:Bag></dc:subject>` : '') +
    (comment ? `<exif:UserComment><rdf:Alt><rdf:li xml:lang="x-default">${esc(comment)}</rdf:li></rdf:Alt></exif:UserComment>` : '') +
    `</rdf:Description>`
  const xml = `<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">${desc}</rdf:RDF></x:xmpmeta><?xpacket end="w"?>`
  return segment(0xe1, concat(enc.encode('http://ns.adobe.com/xap/1.0/\0'), enc.encode(xml)))
}
const concat = (...parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length } return out }
function segment(marker: number, body: Uint8Array) {
  if (body.length + 2 > 65535) throw new Error('Metadata is too long for a JPEG header.')
  return concat(new Uint8Array([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255]), body)
}
const startsWith = (b: Uint8Array, s: string) => { const t = enc.encode(s); return b.length >= t.length && t.every((c, i) => b[i] === c) }

// The final list written into a file: split on commas or semicolons (so no entry can turn into several tags
// later), each tag once whatever its case, and never more than 40. Every writer goes through this.
export const JPEG_MAX_TAGS = 40
export function finalTags(keywords: string[], max = JPEG_MAX_TAGS) {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of keywords) for (const part of String(raw).split(/[,;\n\r]+/)) {
    const k = part.replace(/\s+/g, ' ').trim()
    const key = k.toLowerCase()
    if (!k || seen.has(key)) continue
    seen.add(key); out.push(k)
    if (out.length === max) return out
  }
  return out
}

// Rewrites a JPEG so it carries only the new Tags, a 5-star Rating and Comments. Every old tag source is
// removed first, so tags from before (or from an earlier run of this tool) can never add up:
//  - all APP1 segments (EXIF with Windows Tags, XMP, extended XMP, any other variant),
//  - all APP13 segments (Photoshop / IPTC keywords),
//  - APP2 FlashPix and multi-picture data, and anything stored after the end of the image.
// The image data itself is copied byte for byte. No Title or Subject is written.
export function writeJpegMeta(src: Uint8Array, keywords: string[], comment: string): Uint8Array {
  keywords = finalTags(keywords)
  if (src[0] !== 0xff || src[1] !== 0xd8) throw new Error('Not a JPEG file.')
  const keep: Uint8Array[] = []
  let i = 2, jfif: Uint8Array | null = null, kept: ExifEntry[] = []
  while (i < src.length) {
    if (src[i] !== 0xff) throw new Error('This JPEG could not be read.')
    const marker = src[i + 1]
    if (marker === 0xff) { i++; continue } // fill byte
    if (marker === 0xda || marker === 0xd9) break // image data starts
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue }
    const len = (src[i + 2] << 8) | src[i + 3]
    if (len < 2 || i + 2 + len > src.length) throw new Error('This JPEG could not be read.')
    const seg = src.subarray(i, i + 2 + len), body = seg.subarray(4)
    if (marker === 0xe1 && !kept.length && startsWith(body, 'Exif')) kept = keptExif(body)
    const drop = marker === 0xe1 || marker === 0xed
      || (marker === 0xe2 && (startsWith(body, 'FPXR') || startsWith(body, 'MPF')))
    if (marker === 0xe0 && !jfif && startsWith(body, 'JFIF')) jfif = seg
    else if (!drop) keep.push(seg)
    i += 2 + len
  }
  if (src[i] !== 0xff || src[i + 1] !== 0xda) throw new Error('This JPEG has no image data.')
  // The image data runs to the end-of-image marker; whatever a camera or editor appended after that is left out.
  // Inside the data 0xFF is always followed by 0x00 or a restart marker. A progressive JPEG has tables between its
  // scans, stepped over by their length so that nothing inside a table is taken for the end.
  let end = src.length
  for (let j = i; j < src.length - 1;) {
    const m = src[j + 1]
    if (src[j] !== 0xff || m === 0xff) { j++; continue }
    if (m === 0x00 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { j += 2; continue }
    if (m === 0xd9) { end = j + 2; break }
    j += 2 + Math.max(2, (src[j + 2] << 8) | src[j + 3])
  }
  return concat(new Uint8Array([0xff, 0xd8]), ...(jfif ? [jfif] : []), exifSegment(keywords, comment, kept), xmpSegment(keywords, comment), ...keep, src.subarray(i, end))
}

// Width and height of a JPEG, from its frame header (no decoding).
export function jpegSize(b: Uint8Array): [number, number] | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null
  let i = 2
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i++; continue }
    const m = b[i + 1]
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7) || m === 0xff) { i += m === 0xff ? 1 : 2; continue }
    const len = (b[i + 2] << 8) | b[i + 3]
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]]
    i += 2 + len
  }
  return null
}

// Adobe Stock's design template rules (helpx.adobe.com, Contributor > Submit design templates and
// "Tips for effective titles and keywords"): what the page checks before export.
export const ADOBE = {
  formats: /\.(ait|psdt|indt)$/i,
  maxFileMb: 500,
  thumbnail: { name: 'Thumbnail.jpg', w: 2048, h: 1424 },
  preview: { name: 'Preview1.jpg', w: 2048, minH: 1536, maxH: 6144 },
  titleIdeal: 70,
  titleMax: 200,
  keywordsMax: 49,
}

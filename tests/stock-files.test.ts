import { describe, expect, it } from 'vitest'
import { adler32, indesignXmp } from '../lib/indesign'
import { writeJpegMeta, writeTemplateMeta } from '../lib/stock-files'

const hex = (s: string) => Uint8Array.from(s.match(/../g)!, h => parseInt(h, 16))
const GUID = hex('0606edf5d81d46e5bd31efe7fe74b71d'), HEAD = hex('de39397951884b6c8e63eef8aee0dd38'), TAIL = hex('fdcedb70f7864b4fa4d3c728b3417106')
const enc = new TextEncoder()
const cat = (...p: Uint8Array[]) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of p) { o.set(x, at); at += x.length } return o }
const xmp = (inside = '', pad = 4000) => enc.encode(`<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF><rdf:Description rdf:about="">${inside}<xmp:CreatorTool>Adobe InDesign 17.4 (Windows)</xmp:CreatorTool></rdf:Description></rdf:RDF></x:xmpmeta>${' '.repeat(pad)}<?xpacket end="w"?>`)
// A small InDesign file: two master pages, database pages (with whatever is in db), then the XMP object.
function indd(db: Uint8Array, packet = xmp('<dc:subject><rdf:Bag><rdf:li>old</rdf:li></rdf:Bag></dc:subject>')) {
  const pages = 2 + Math.ceil(db.length / 4096), b = new Uint8Array(pages * 4096), dv = new DataView(b.buffer)
  for (const [at, seq] of [[0, 7], [4096, 6]]) { b.set(GUID, at); b[at + 24] = 1; dv.setBigUint64(at + 264, BigInt(seq), true); dv.setUint32(at + 280, pages, true) }
  b.set(db, 8192)
  const data = new Uint8Array(packet.length + 4); new DataView(data.buffer).setUint32(0, packet.length, true); data.set(packet, 4)
  const ids = new Uint8Array(16), w = new DataView(ids.buffer)
  w.setUint32(0, 0x80000001, true); w.setUint32(4, 0xc0000000, true); w.setUint32(8, data.length, true); w.setUint32(12, adler32(data), true)
  return cat(b, HEAD, ids, data, TAIL, ids, new Uint8Array(500))
}
const words = ['flyer', 'moving', 'service', 'template']
function check(before: Uint8Array, after: Uint8Array) {
  const x = indesignXmp(after)!
  expect(after.length).toBe(before.length)
  let outside = 0
  for (let i = 0; i < before.length; i++) if (before[i] !== after[i] && !(i >= x.start && i < x.end) && !(i >= x.checksumAt && i < x.checksumAt + 4)) outside++
  expect(outside).toBe(0)
  expect(new DataView(after.buffer, after.byteOffset).getUint32(x.checksumAt, true)).toBe(adler32(after, x.dataStart, x.end))
}

describe('Keywords into an InDesign file', () => {
  const binary = Uint8Array.from({ length: 9000 }, (_, i) => (i * 73 + (i >> 3)) & 255)
  it('changes only the packet and its checksum', () => {
    const src = indd(binary), out = writeTemplateMeta(src, 'Moving Flyer', words, 'a.indt')!
    check(src, out.bytes)
    const text = new TextDecoder().decode(out.bytes)
    expect(text).toContain('<rdf:li>moving</rdf:li>'); expect(text).not.toContain('<rdf:li>old</rdf:li>')
  })
  it('leaves a half packet and the tags of a placed photo in the database alone', () => {
    const half = enc.encode('<?xpacket begin="\ufeff" id="x"?><x:xmpmeta><rdf:RDF><dc:subject><rdf:Bag>')
    const src = indd(cat(binary, half, binary, enc.encode('</rdf:Bag></dc:subject>'), xmp('<dc:subject>photo</dc:subject>'), binary, half, binary))
    check(src, writeTemplateMeta(src, 'Moving Flyer', words, 'a.indt')!.bytes)
  })
  it('does not write a file it cannot follow', () => {
    const src = indd(binary); src.fill(0, 8192 + 4096 * 3, 8192 + 4096 * 3 + 16)
    expect(writeTemplateMeta(src, 'T', words, 'a.indt')).toBeNull()
  })
})
describe('Tags into a JPEG', () => {
  const seg = (m: number, body: number[] | Uint8Array) => cat(Uint8Array.of(255, m, (body.length + 2) >> 8, (body.length + 2) & 255), Uint8Array.from(body))
  const exif = seg(0xe1, cat(enc.encode('Exif\0\0'), hex('49492a0008000000010012010300010000000600000000000000')))
  const scan = Uint8Array.from([1, 2, 255, 0, 3]), table = seg(0xc4, [0x10, 255, 0xd9, 7]), sos = seg(0xda, [1, 1, 0, 0, 63, 0])
  const image = cat(sos, scan, table, sos, scan, Uint8Array.of(255, 0xd9))
  it('keeps every byte of the picture, also with tables between scans, and how it is turned', () => {
    const out = writeJpegMeta(cat(Uint8Array.of(255, 0xd8), exif, image, enc.encode('extra')), words, 'A4')
    expect([...out.slice(-image.length)]).toEqual([...image])
    const s = Buffer.from(out).toString('hex')
    expect(s).toContain('120103000100000006000000')
  })
  it('refuses a cut-off JPEG instead of writing it', () => {
    expect(() => writeJpegMeta(Uint8Array.of(255, 0xd8, 255, 0xe0, 1, 0, 1), words, '')).toThrow()
  })
})

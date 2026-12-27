import { describe, expect, it } from 'vitest'
import { indesignPages, indesignPageSize, isIndesignFile } from '../lib/indesign'
import { readArtInfo, describeArt } from '../lib/stock-files'
import { artInfoFromBlob } from '../lib/template-csv/art-info'

const MAGIC = [0x06, 0x06, 0xed, 0xf5, 0xd8, 0x1d, 0x46, 0xe5, 0xbd, 0x31, 0xef, 0xe7, 0xfe, 0x74, 0xb7, 0x1d]
// A fake InDesign file: the header GUID, some filler, and page-bounds records (tag 0x05DD, 32 bytes).
function fakeIndd(pages: [number, number][], filler = 300) {
  const parts: number[] = [...MAGIC, ...Array(filler).fill(7)]
  for (const [w, h] of pages) {
    const rec = new DataView(new ArrayBuffer(40))
    rec.setUint32(0, 0x05dd, true); rec.setUint32(4, 32, true)
    rec.setFloat64(8, 0, true); rec.setFloat64(16, 0, true); rec.setFloat64(24, w, true); rec.setFloat64(32, h, true)
    parts.push(...new Uint8Array(rec.buffer), ...Array(50).fill(1))
  }
  return new Uint8Array(parts)
}
const A4: [number, number] = [595.2755905511812, 841.8897637795276]

describe('InDesign page size', () => {
  it('recognises InDesign files by their header', () => {
    expect(isIndesignFile(fakeIndd([A4]))).toBe(true)
    expect(isIndesignFile(new Uint8Array(40))).toBe(false)
  })
  it('takes the size most page records agree on', () => {
    expect(indesignPageSize(fakeIndd([A4, A4, [612, 792]]))).toEqual(A4)
    expect(indesignPageSize(fakeIndd([]))).toBeNull()
  })
  it('Metadata tool: an A4 .indt reads "A4" (page count left to the designer)', async () => {
    const info = await readArtInfo(fakeIndd([A4, A4]), 'Brochure.indt')
    expect(info && describeArt(info)).toBe('A4')
  })
  it('Batch: the same file reads "A4", also without a file name', async () => {
    expect(await artInfoFromBlob(new Blob([fakeIndd([A4])]))).toBe('A4')
  })
  it('US Letter reads in inches', async () => {
    const info = await readArtInfo(fakeIndd([[612, 792]]), 'Flyer.indd')
    expect(info && describeArt(info)).toBe('8.5 x 11 in')
  })
})

// A document the way InDesign writes it: the list of spreads (0x0501), page objects that name their spread (0x015B)
// before or after their bounds (0x05DD), and the table of objects with the type of each (0x050F is a page).
function fakeDoc(spreads: number[], pages: { on: number; box: [number, number, number, number]; late?: boolean }[], opts: { tableExtra?: number } = {}) {
  const parts: number[] = [...MAGIC]
  const u32 = (...v: number[]) => { for (const x of v) parts.push(x & 255, (x >> 8) & 255, (x >> 16) & 255, (x >>> 24) & 255) }
  const f64 = (...v: number[]) => { const d = new DataView(new ArrayBuffer(8 * v.length)); v.forEach((x, i) => d.setFloat64(i * 8, x, true)); parts.push(...new Uint8Array(d.buffer)) }
  u32(0x0501, 4 + 4 * spreads.length, spreads.length, ...spreads, 0, 0)
  for (const p of pages) {
    const owner = () => u32(0x015b, 12, p.on, p.on + 1, 0), move = () => { u32(0x05cc, 48); f64(1, 0, 0, 1, 0, 0) }
    if (!p.late) { owner(); move() }
    u32(0x05dd, 32); f64(...p.box); u32(0x2c5d, 16, 0, 1, 1, 0)
    if (p.late) owner()
    u32(0, 0, 0)
  }
  u32(0, 0)
  for (let n = 0; n < pages.length + (opts.tableExtra ?? 0); n++) u32(1000 + n, 0x050f, 0, 0)
  u32(2000, 0x0301, 0, 0)
  return new Uint8Array(parts)
}
describe('InDesign page count', () => {
  const box = (w: number, h: number): [number, number, number, number] => [0, 0, w, h]
  it('counts the pages of the document, not the master pages', () => {
    const r = indesignPages(fakeDoc([10, 20, 30], [10, 20, 30, 99].map(on => ({ on, box: box(1080, 1080) }))))
    expect(r).toMatchObject({ count: 3, sure: true })
  })
  it('counts two pages side by side, whichever order the parts are in', () => {
    const r = indesignPages(fakeDoc([10, 20], [{ on: 10, box: box(...A4) }, { on: 20, box: box(...A4) }, { on: 20, box: box(...A4), late: true }]))
    expect(r).toMatchObject({ count: 3, sure: true })
  })
  it('counts a page whose size was changed later, or whose corner has a rounding leftover', () => {
    const r = indesignPages(fakeDoc([10, 20], [{ on: 10, box: [-302.36, -479.05, 897.64, 1320.95] }, { on: 20, box: [1e-14, 0, 1200, 1800] }]))
    expect(r?.count).toBe(2)
    expect(r?.sizes[0].map(Math.round)).toEqual([1200, 1800])
  })
  it('says so when the two counts do not agree', async () => {
    const file = fakeDoc([10, 20], [{ on: 10, box: box(1080, 1080) }], { tableExtra: 1 })
    expect(indesignPages(file)).toMatchObject({ count: 2, sure: false })
    expect((await readArtInfo(file, 'Post.indt'))?.unsure).toBe(true)
  })
  it('both tools write the count', async () => {
    const file = fakeDoc([10, 20], [10, 20].map(on => ({ on, box: box(...A4) })))
    expect(describeArt((await readArtInfo(file, 'Flyer.indt'))!)).toBe('A4, 2 Pages')
    expect(await artInfoFromBlob(new Blob([file]))).toBe('A4, 2 Pages')
  })
})

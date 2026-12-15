import { describe, expect, it } from 'vitest'
import { indesignPageSize, isIndesignFile } from '../lib/indesign'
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
  it('Metadata tool: an A4 .indt reads "210 x 297 mm" (page count left to the designer)', async () => {
    const info = await readArtInfo(fakeIndd([A4, A4]), 'Brochure.indt')
    expect(info && describeArt(info)).toBe('210 x 297 mm')
  })
  it('Batch: the same file reads "210 x 297 mm", also without a file name', async () => {
    expect(await artInfoFromBlob(new Blob([fakeIndd([A4])]))).toBe('210 x 297 mm')
  })
  it('US Letter reads in inches', async () => {
    const info = await readArtInfo(fakeIndd([[612, 792]]), 'Flyer.indd')
    expect(info && describeArt(info)).toBe('8.5 x 11 in')
  })
})

import { describe, it, expect } from 'vitest'
import { unitForPoints, fromPoints } from '../lib/print-size'
const s = (w: number, h: number, hint?: string) => { const u = unitForPoints(w, h, hint); return `${fromPoints(w, u)} x ${fromPoints(h, u)} ${u}` }
describe('print size', () => {
  it('cases', () => {
    expect(s(595.2756, 841.8898)).toBe('210 x 297 mm')      // A4
    expect(s(841.89, 595.28)).toBe('297 x 210 mm')          // A4 landscape
    expect(s(612, 792)).toBe('8.5 x 11 in')                 // Letter
    expect(s(1080, 1080)).toBe('1080 x 1080 px')
    expect(s(1920, 1080)).toBe('1920 x 1080 px')
    expect(s(1080, 1350)).toBe('1080 x 1350 px')
    expect(s(4500, 3000)).toBe('4500 x 3000 px')
    expect(s(240.945, 155.906)).toBe('85 x 55 mm')          // business card
    expect(s(283.465, 283.465)).toBe('100 x 100 mm')        // custom mm
    expect(s(1000, 1000, 'mm')).toBe('352.8 x 352.8 mm')
    expect(s(800, 600)).toBe('800 x 600 px')
    expect(s(1200, 628)).toBe('1200 x 628 px')
  })
})

import { readArtInfo, describeArt } from '../lib/stock-files'
import { readArtInfo as readSync, describeArt as describeSync } from '../lib/template-csv/art-info'
const enc = (t: string) => new TextEncoder().encode(t)
const pdf = (boxes: string[]) => enc('%PDF-1.6\n' + boxes.map((b, i) => `${i + 3} 0 obj\n<< /Type /Page /MediaBox [${b}] >>\nendobj\n`).join(''))
describe('readArtInfo', () => {
  it('A4 pdf page is mm', async () => {
    expect(describeArt((await readArtInfo(pdf(['0 0 595.276 841.89']), 'a.pdf'))!)).toBe('210 x 297 mm, 1 Page')
    expect(describeSync(readSync(enc('3 0 obj<</Type/Page/MediaBox[0 0 595.276 841.89]>>endobj'))!)).toBe('210 x 297 mm, 1 Page')
  })
  it('web pdf pages stay px', async () => {
    expect(describeArt((await readArtInfo(pdf(['0 0 1080 1080', '0 0 1080 1080']), 'a.pdf'))!)).toBe('1080 x 1080 px, 2 Pages')
  })
  it('mixed A4 + A5', async () => {
    expect(describeArt((await readArtInfo(pdf(['0 0 595.276 841.89', '0 0 419.528 595.276']), 'a.pdf'))!)).toBe('210 x 297 / 148 x 210 mm, 2 Pages')
  })
  it('XMP in points', async () => {
    const x = '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><xmpTPg:NPages>1</xmpTPg:NPages><xmpTPg:MaxPageSize><stDim:w>595.275591</stDim:w><stDim:h>841.889764</stDim:h><stDim:unit>Points</stDim:unit></xmpTPg:MaxPageSize></x:xmpmeta><?xpacket end="w"?>'
    expect(describeSync(readSync(enc(x))!)).toBe('210 x 297 mm, 1 Page')
    expect(describeArt((await readArtInfo(enc(x), 'a.indt'))!)).toBe('210 x 297 mm, 1 Page')
  })
})

import { detectColorspace } from '../lib/template-csv/metadata'
describe('colorspace', () => {
  it('mm print is CMYK, px is RGB', () => {
    expect(detectColorspace('210 x 297 mm')).toBe('CMYK')
    expect(detectColorspace('8.5 x 11 in')).toBe('CMYK')
    expect(detectColorspace('1080 x 1080 px')).toBe('RGB')
  })
})

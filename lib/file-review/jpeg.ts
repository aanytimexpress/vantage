import type { JpegFacts } from './types'

// Reads what Adobe checks from a JPEG's header: real JPEG or not, pixel size, color (gray, RGB or CMYK) and
// resolution (JFIF density, or EXIF X resolution when there is no JFIF density).
export function readJpeg(b: Uint8Array): JpegFacts {
  const none: JpegFacts = { ok: false, width: 0, height: 0, components: 0, ppi: null, progressive: false }
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return none
  let i = 2, width = 0, height = 0, components = 0, progressive = false
  let jfif: number | null = null, exif: number | null = null
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) { i++; continue }
    const marker = b[i + 1]
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue }
    if (marker === 0xd9 || marker === 0xda) break
    const len = (b[i + 2] << 8) | b[i + 3]
    const seg = i + 4
    if (marker === 0xe0 && b[seg] === 0x4a && b[seg + 1] === 0x46 && b[seg + 2] === 0x49 && b[seg + 3] === 0x46) {
      const unit = b[seg + 7], x = (b[seg + 8] << 8) | b[seg + 9]
      if (unit === 1 && x > 1) jfif = x
      else if (unit === 2 && x > 1) jfif = x * 2.54
    } else if (marker === 0xe1 && b[seg] === 0x45 && b[seg + 1] === 0x78 && b[seg + 2] === 0x69 && b[seg + 3] === 0x66) {
      exif = exifResolution(b.subarray(seg + 6, seg + len - 2))
    } else if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
      height = (b[seg + 1] << 8) | b[seg + 2]
      width = (b[seg + 3] << 8) | b[seg + 4]
      components = b[seg + 5]
      progressive = marker === 0xc2 || marker === 0xc6 || marker === 0xca || marker === 0xce
    }
    i = seg + len - 2
  }
  return { ok: width > 0 && height > 0, width, height, components, ppi: jfif ?? exif, progressive }
}

function exifResolution(t: Uint8Array): number | null {
  if (t.length < 8) return null
  const le = t[0] === 0x49
  const dv = new DataView(t.buffer, t.byteOffset, t.byteLength)
  const u16 = (o: number) => dv.getUint16(o, le), u32 = (o: number) => dv.getUint32(o, le)
  try {
    const ifd = u32(4)
    const n = u16(ifd)
    let x: number | null = null, unit = 2
    for (let k = 0; k < n; k++) {
      const e = ifd + 2 + k * 12
      const tag = u16(e)
      if (tag === 0x011a) { const off = u32(e + 8); const den = u32(off + 4); x = den ? u32(off) / den : null }
      if (tag === 0x0128) unit = u16(e + 8)
    }
    if (!x || x <= 1) return null
    return unit === 3 ? x * 2.54 : x
  } catch { return null }
}

export const colorName = (components: number) => components === 4 ? 'CMYK' : components === 1 ? 'Grayscale' : components === 3 ? 'RGB' : 'Unknown'

// InDesign (.indd / .indt) page size, read from the file itself.
//
// InDesign does not write the page size or page count into its XMP (only an exported PDF has
// xmpTPg:MaxPageSize / xmpTPg:NPages), so readers that only look at the XMP find nothing. Inside the
// file every page keeps its bounds as a small record: tag 0x05DD, length 32, then four little-endian
// doubles [top, left, width, height] in points, with top and left 0. An A4 page reads
// 0, 0, 595.276, 841.89. The file also keeps older copies of these records, so the size that most
// records agree on is the page size. The page count can't be read this way (old copies make the
// records unreliable to count), so it is left for the designer to fill in.

const MAGIC = [0x06, 0x06, 0xed, 0xf5, 0xd8, 0x1d, 0x46, 0xe5, 0xbd, 0x31, 0xef, 0xe7, 0xfe, 0x74, 0xb7, 0x1d]

/** True for InDesign documents and templates (they start with InDesign's own 16-byte GUID). */
export const isIndesignFile = (b: Uint8Array) => b.length > 16 && MAGIC.every((v, i) => b[i] === v)

/** Page width and height in points, or null when no page record is found. */
export function indesignPageSize(b: Uint8Array): [number, number] | null {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const votes = new Map<string, { size: [number, number]; n: number }>()
  for (let i = 0; i + 40 <= b.length; i++) {
    // dd 05 00 00 20 00 00 00
    if (b[i] !== 0xdd || b[i + 1] !== 0x05 || b[i + 2] || b[i + 3] || b[i + 4] !== 0x20 || b[i + 5] || b[i + 6] || b[i + 7]) continue
    const top = dv.getFloat64(i + 8, true), left = dv.getFloat64(i + 16, true)
    const w = dv.getFloat64(i + 24, true), h = dv.getFloat64(i + 32, true)
    if (top !== 0 || left !== 0 || !(w >= 9 && w <= 15552) || !(h >= 9 && h <= 15552)) continue
    const key = `${w.toFixed(2)}x${h.toFixed(2)}`
    const v = votes.get(key)
    if (v) v.n++; else votes.set(key, { size: [w, h], n: 1 })
  }
  let best: { size: [number, number]; n: number } | null = null
  for (const v of votes.values()) if (!best || v.n > best.n) best = v
  return best ? best.size : null
}

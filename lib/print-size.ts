// Illustrator artboards and PDF pages are measured in points (1/72 inch). In a pixel document Illustrator
// treats 1 point as 1 pixel, so web and social templates come out as whole numbers like 1080 x 1080.
// Print documents are made in millimetres or inches, so an A4 artboard is 595.28 x 841.89 points. Showing
// that as "595 x 842 px" is wrong for a print template: it should read "210 x 297 mm".
// printSize() decides which unit the designer used and converts the points to it.

export type SizeUnit = 'px' | 'mm' | 'cm' | 'in'

const PT_PER_MM = 72 / 25.4
const TOL_PT = 1.5

// Common print sizes (portrait; landscape is matched too).
const PAPER_MM: [number, number][] = [
  [297, 420], [210, 297], [148, 210], [105, 148], [74, 105], // A3, A4, A5, A6, A7
  [250, 353], [176, 250], [125, 176], // B4, B5, B6
  [99, 210], [110, 220], // DL leaflet, DL envelope
  [85, 55], [85, 54], [90, 50], [90, 55], // business cards
  [420, 594], [594, 841], // A2, A1
]
const PAPER_IN: [number, number][] = [
  [8.5, 11], [8.5, 14], [11, 17], [5.5, 8.5], [4.25, 5.5], // Letter, Legal, Tabloid, half and quarter letter
  [3.5, 2], [4, 6], [5, 7], [6, 9], [8, 10], [11, 14], // business card, postcards, photo and flyer sizes
  [18, 24], [24, 36], [12, 18], // posters
]

const matches = (wPt: number, hPt: number, list: [number, number][], ptPerUnit: number) =>
  list.some(([a, b]) => {
    const pa = a * ptPerUnit, pb = b * ptPerUnit
    return (Math.abs(wPt - pa) <= TOL_PT && Math.abs(hPt - pb) <= TOL_PT) || (Math.abs(wPt - pb) <= TOL_PT && Math.abs(hPt - pa) <= TOL_PT)
  })

const isWhole = (v: number) => Math.abs(v - Math.round(v)) < 0.02
const onHalfMm = (pt: number) => { const mm = pt / PT_PER_MM; return Math.abs(mm * 2 - Math.round(mm * 2)) < 0.06 }

/**
 * The unit a document of this size (in points) was most likely made in.
 * hint: the unit the file itself names (Illustrator's XMP ruler unit), used when it is a print unit.
 */
export function unitForPoints(wPt: number, hPt: number, hint?: string): SizeUnit {
  if (hint === 'mm' || hint === 'cm' || hint === 'in') return hint
  if (matches(wPt, hPt, PAPER_IN, 72)) return 'in'
  if (matches(wPt, hPt, PAPER_MM, PT_PER_MM)) return 'mm'
  // Not whole points on a side, but whole or half millimetres: a custom print size made in millimetres.
  if ((!isWhole(wPt) || !isWhole(hPt)) && onHalfMm(wPt) && onHalfMm(hPt)) return 'mm'
  return 'px'
}

/** Converts a length in points to the unit, rounded the way the size is written (px whole, mm one decimal). */
export function fromPoints(pt: number, unit: SizeUnit): number {
  if (unit === 'mm') return Math.round((pt / PT_PER_MM) * 10) / 10
  if (unit === 'cm') return Math.round((pt / PT_PER_MM / 10) * 100) / 100
  if (unit === 'in') return Math.round((pt / 72) * 100) / 100
  return Math.round(pt)
}

// A4 in each unit: 210 x 297 mm, 21 x 29.7 cm, 8.27 x 11.69 in, and in pixels at 72, 96, 150 and 300 ppi.
const A4: Record<string, [number, number, number][]> = {
  mm: [[210, 297, 0.6]], cm: [[21, 29.7, 0.06]], in: [[8.27, 11.69, 0.03]],
  px: [[595, 842, 1], [794, 1123, 1], [1240, 1754, 2], [2480, 3508, 2]],
}
export const isA4 = (w: number, h: number, unit: string) => {
  const [short, long] = w < h ? [w, h] : [h, w]
  return (A4[unit] ?? []).some(([a, b, tol]) => Math.abs(short - a) <= tol && Math.abs(long - b) <= tol)
}

// A3 (297 x 420 mm), written "A3" like the team's CSVs do (Batch482). Print units only: 842 x 1191 px is a screen size.
const A3: Record<string, [number, number, number][]> = { mm: [[297, 420, 0.8]], cm: [[29.7, 42, 0.08]], in: [[11.69, 16.54, 0.03]] }
export const isA3 = (w: number, h: number, unit: string) => {
  const [short, long] = w < h ? [w, h] : [h, w]
  return (A3[unit] ?? []).some(([a, b, tol]) => Math.abs(short - a) <= tol && Math.abs(long - b) <= tol)
}

/** A size the way it is written in Comments and the CSV: "A4" or "A3" for those pages (either way up), else "1080 x 1350 px". */
export function sizeText(w: number, h: number, unit: string): string {
  if (isA4(w, h, unit)) return 'A4'
  if (isA3(w, h, unit)) return 'A3'
  const n = (v: number) => unit === 'px' ? String(Math.round(v)) : String(Math.round(v * 100) / 100)
  return `${n(w)} x ${n(h)} ${unit}`
}

/** Older Comments that spell an A4 page out ("210 x 297 mm, 2 Pages") in today's form ("A4, 2 Pages"). */
export const shortenA4 = (text: string) =>
  text.replace(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(px|mm|cm|in)\b/gi, (all, w, h, u) => isA4(Number(w), Number(h), u.toLowerCase()) ? 'A4' : isA3(Number(w), Number(h), u.toLowerCase()) ? 'A3' : all)

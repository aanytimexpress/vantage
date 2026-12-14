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

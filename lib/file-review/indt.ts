// The text of an InDesign file (INDT / INDD) read straight from its bytes, so spelling, brand names, trademark signs
// and real years can be checked without a PDF export.
//
// InDesign keeps each story's text in a record that starts
//   02 02 00 00 | 4 bytes | 01 00 | 4 bytes | character count (uint32 LE) | 1 byte | '@'
// followed by the characters: plain Latin-1 bytes, and any other character as 01 xx lo hi (UTF-16 code unit
// hi:lo), which may be followed by a 1-byte length and '@' where the next plain run starts.
// Found by reading real files; it is a best effort, so the PDF export stays the better source when it is given.

export function indtStories(bytes: Uint8Array): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const n = bytes.length
  for (let i = 0; i + 20 < n; i++) {
    if (bytes[i] !== 0x02 || bytes[i + 1] !== 0x02 || bytes[i + 2] !== 0 || bytes[i + 3] !== 0) continue
    if (bytes[i + 8] !== 0x01 || bytes[i + 9] !== 0x00) continue
    const count = bytes[i + 14] | (bytes[i + 15] << 8) | (bytes[i + 16] << 16) | (bytes[i + 17] << 24)
    if (bytes[i + 19] !== 0x40 || count <= 0 || count > 200000) continue
    let p = i + 20
    const chars: string[] = []
    let bad = 0
    while (chars.length < count && p < n) {
      const c = bytes[p]
      if (c === 0x01 && p + 3 < n) {
        chars.push(String.fromCharCode(bytes[p + 2] | (bytes[p + 3] << 8)))
        p += 4
        if (p + 1 < n && bytes[p + 1] === 0x40) p += 2
      } else {
        if (c === 0 || (c < 0x20 && c !== 0x0d && c !== 0x09 && c !== 0x0a)) bad++
        chars.push(String.fromCharCode(c))
        p++
      }
    }
    i = p - 1
    if (bad > 2) continue
    const text = chars.join('').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufeff]/g, '').replace(/\r/g, '\n').trim()
    // Only text with words in it: page numbers ("04") and stray marks are left out.
    if (!/\p{L}{2,}/u.test(text) || seen.has(text)) continue
    seen.add(text)
    out.push(text)
  }
  return out
}

// Fonts the INDT names that were missing on the computer when it was saved. InDesign keeps a record per font style:
//   '@' style, its PostScript name, '@' full name, ... and, only when the font was installed, its '@Version ...' string.
// A style without that version string was missing: InDesign shows it in pink and substitutes another font.
// Returns full names (one per style), most often a family the file's XMP font list doesn't even mention.
export function indtMissingFonts(bytes: Uint8Array): string[] {
  const text = new TextDecoder('latin1').decode(bytes)
  const re = /@([^\x00-\x1f@]{1,40})[\x00-\x1f]{1,3}([A-Za-z][A-Za-z0-9]{1,40}-[A-Za-z0-9]{1,30})[\s\S]{1,12}?@([^\x00-\x1f@]{3,80})/g
  const found: { full: string; ps: string; at: number; end: number }[] = []
  for (let m = re.exec(text); m; m = re.exec(text)) found.push({ full: m[3].trim(), ps: m[2], at: m.index, end: re.lastIndex })
  const missing = new Map<string, string>()
  const installed = new Set<string>()
  found.forEach((f, i) => {
    const until = Math.min(found[i + 1]?.at ?? text.length, f.end + 400)
    const has = /@Version \d/.test(text.slice(f.end, until))
    if (has) installed.add(f.ps)
    else if (!missing.has(f.ps)) missing.set(f.ps, f.full)
  })
  return [...missing].filter(([ps]) => !installed.has(ps)).map(([, full]) => full)
}

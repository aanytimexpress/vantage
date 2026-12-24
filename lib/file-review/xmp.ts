// What a template file's XMP metadata tells about it. Photoshop, Illustrator and InDesign all keep an XMP packet
// at the start of the file with the app name, fonts used, swatches, color plates, linked files and page count.

export type XmpFont = { name: string; family: string; face: string; type: string; file: string }
export type XmpFacts = {
  creator: string | null
  fonts: XmpFont[]
  swatches: { name: string; mode: string; type: string }[]
  plates: string[]
  links: { path: string; form: string }[]
  pages: number
  colorMode: 'RGB' | 'CMYK' | 'Gray' | 'Other' | null
  ppi: number | null
  textLayers: { layer: string; text: string }[]
}

const latin1 = new TextDecoder('latin1')
const utf8 = new TextDecoder('utf-8')

function packets(bytes: Uint8Array): string[] {
  const text = latin1.decode(bytes)
  const out: string[] = []
  let i = text.indexOf('<?xpacket begin=')
  while (i !== -1) {
    const e = text.indexOf('<?xpacket end=', i)
    if (e === -1) break
    const close = text.indexOf('>', e)
    if (close === -1) break
    out.push(utf8.decode(bytes.subarray(i, close + 1)))
    i = text.indexOf('<?xpacket begin=', close)
  }
  // Some files keep the XMP without the xpacket wrapper.
  if (!out.length) {
    const s = text.indexOf('<x:xmpmeta'), e = text.indexOf('</x:xmpmeta>', s)
    if (s !== -1 && e !== -1) out.push(utf8.decode(bytes.subarray(s, e + 12)))
  }
  return out
}

const unescape = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&amp;/g, '&')
// A field written either as <ns:key>value</ns:key> or as ns:key="value".
function field(block: string, key: string): string {
  const el = block.match(new RegExp(`<${key}>([\\s\\S]*?)</${key}>`))
  if (el) return unescape(el[1].replace(/<[^>]+>/g, '').trim())
  const at = block.match(new RegExp(`${key}="([^"]*)"`))
  return at ? unescape(at[1]) : ''
}
// The <rdf:li> items inside one property.
function items(packet: string, key: string): string[] {
  const m = packet.match(new RegExp(`<${key}>([\\s\\S]*?)</${key}>`))
  if (!m) return []
  const out: string[] = []
  const re = /<rdf:li\b([^>]*?)(\/>|>([\s\S]*?)<\/rdf:li>)/g
  let x: RegExpExecArray | null
  while ((x = re.exec(m[1]))) out.push(`${x[1]} ${x[3] ?? ''}`)
  return out
}

export function readXmp(bytes: Uint8Array): XmpFacts {
  const all = packets(bytes)
  // The document's own packet: the one with page or font information, else the largest.
  const main = all.find(p => /xmpTPg:|photoshop:ColorMode|illustrator:/i.test(p)) ?? [...all].sort((a, b) => b.length - a.length)[0] ?? ''
  const fonts = items(main, 'xmpTPg:Fonts').map(b => ({
    name: field(b, 'stFnt:fontName'), family: field(b, 'stFnt:fontFamily'), face: field(b, 'stFnt:fontFace'),
    type: field(b, 'stFnt:fontType'), file: field(b, 'stFnt:fontFileName'),
  })).filter(f => f.name || f.family)
  const swatches: XmpFacts['swatches'] = []
  const sg = main.match(/<xmpTPg:SwatchGroups>([\s\S]*?)<\/xmpTPg:SwatchGroups>/)?.[1] ?? ''
  const sw = /<rdf:li\b[^>]*>(?:(?!<rdf:li\b)[\s\S])*?xmpG:swatchName[\s\S]*?<\/rdf:li>/g
  let s: RegExpExecArray | null
  while ((s = sw.exec(sg))) {
    const b = s[0]
    const name = field(b, 'xmpG:swatchName')
    if (name) swatches.push({ name, mode: field(b, 'xmpG:mode'), type: field(b, 'xmpG:type') })
  }
  const plates = items(main, 'xmpTPg:PlateNames').map(b => unescape(b.replace(/<[^>]+>/g, '').trim())).filter(Boolean)
  const links = items(main, 'xmpMM:Manifest').map(b => ({ path: field(b, 'stRef:filePath'), form: field(b, 'stMfs:linkForm') })).filter(l => l.path)
  const pages = Number(field(main, 'xmpTPg:NPages')) || 0
  const pm = field(main, 'photoshop:ColorMode')
  let colorMode: XmpFacts['colorMode'] = pm === '3' ? 'RGB' : pm === '4' ? 'CMYK' : pm === '1' ? 'Gray' : pm ? 'Other' : null
  if (!colorMode && plates.length) colorMode = plates.some(p => /cyan|magenta|yellow/i.test(p)) ? 'CMYK' : null
  const res = field(main, 'tiff:XResolution')
  const [n, d] = res.split('/').map(Number)
  const unit = field(main, 'tiff:ResolutionUnit')
  let ppi = res ? (d ? n / d : n) : null
  if (ppi && unit === '3') ppi *= 2.54
  const textLayers = items(main, 'photoshop:TextLayers').map(b => ({ layer: field(b, 'photoshop:LayerName'), text: field(b, 'photoshop:LayerText') })).filter(t => t.text)
  return { creator: field(main, 'xmp:CreatorTool') || null, fonts, swatches, plates, links, pages, colorMode, ppi: ppi && ppi > 1 ? ppi : null, textLayers }
}

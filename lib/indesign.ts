// InDesign (.indd / .indt) pages, read from the file itself.
//
// InDesign writes neither the page size nor the page count into its XMP (only an exported PDF has
// xmpTPg:MaxPageSize / xmpTPg:NPages), so they come from the document's own objects. Every object is a chain of
// parts: tag (4 bytes), length (4 bytes), data. The parts used here (worked out on real files from InDesign 15, 17
// and 21, Dec 2026):
//   0x0501  the document's list of spreads: how many, then the id of each spread. Master spreads are not in it.
//   0x015B  length 12: which spread an object sits on (first number).
//   0x05DD  length 32: the bounds of a page, as doubles [left, top, right, bottom] in points. The corner is
//           usually 0, but not on a page whose size was changed later (-302, -479, 898, 1321 is 1200 x 1800).
//           Only pages have this part, and it stands near the page's 0x015B.
//   0x050F  the type number of a page in the file's table of objects (id, type, 0, 0), master pages included.
// So the pages of the document are the page objects whose spread is in the list. The table is counted as well: when
// the two counts don't agree, the answer is marked as not sure and the designer is asked to check it.

const MAGIC = [0x06, 0x06, 0xed, 0xf5, 0xd8, 0x1d, 0x46, 0xe5, 0xbd, 0x31, 0xef, 0xe7, 0xfe, 0x74, 0xb7, 0x1d]

/** True for InDesign documents and templates (they start with InDesign's own 16-byte GUID). */
export const isIndesignFile = (b: Uint8Array) => b.length > 16 && MAGIC.every((v, i) => b[i] === v)

export type IndesignPages = { count: number; sizes: [number, number][]; sure: boolean }

/** The pages of an InDesign file, or null when they can't be found. sizes: one per page, in points. */
export function indesignPages(b: Uint8Array): IndesignPages | null {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), end = b.length
  const u32 = (i: number) => i + 4 <= end ? dv.getUint32(i, true) : 0
  const lists: number[][] = [], owners: number[] = [], bounds: { at: number; x: number; y: number; w: number; h: number }[] = []
  const typed = new Set<number>() // ids of every page, master pages too
  for (let i = 0; i + 12 <= end; i++) {
    if (b[i + 2] || b[i + 3]) continue
    const lo = b[i], hi = b[i + 1]
    if (lo === 0xdd && hi === 0x05 && u32(i + 4) === 32 && i + 40 <= end) {
      const x = dv.getFloat64(i + 8, true), y = dv.getFloat64(i + 16, true), w = dv.getFloat64(i + 24, true) - x, h = dv.getFloat64(i + 32, true) - y
      if (Math.abs(x) < 15552 && Math.abs(y) < 15552 && w >= 9 && w <= 15552 && h >= 9 && h <= 15552) bounds.push({ at: i, x, y, w, h })
    } else if (lo === 0x5b && hi === 0x01 && u32(i + 4) === 12) owners.push(i)
    else if (lo === 0x01 && hi === 0x05) {
      const len = u32(i + 4), n = u32(i + 8)
      if (len < 8 || len > 40_000 || len !== 4 + 4 * n || i + 8 + len > end) continue
      const ids = Array.from({ length: n }, (_, k) => u32(i + 12 + 4 * k))
      if (ids.every(id => id > 0 && id < 0x1000000) && new Set(ids).size === n) lists.push(ids)
    } else if (lo === 0x0f && hi === 0x05 && i >= 4 && !u32(i + 4) && !u32(i + 8)) {
      // A row of the table: the rows before and after it have a lower and a higher id.
      const id = u32(i - 4), next = u32(i + 12), last = i >= 20 ? u32(i - 20) : 0
      if (id > 0 && id < 0x1000000 && i % 4 === 0 && ((next > id && next < id + 4096) || (last > 0 && last < id && last > id - 4096))) typed.add(id)
    }
  }
  if (!bounds.length) return null
  // Follows the chain of parts from one part until the wanted one (they are a few parts apart in the same object).
  const follow = (from: number, tag: number, len: number) => {
    for (let at = from, k = 0; k < 8; k++) {
      const t = u32(at), l = u32(at + 4)
      if (t === tag && l === len) return at
      if (!t || l > 1024) return -1
      at += 8 + l
    }
    return -1
  }
  const ownerOf = new Map<number, number>()
  for (const o of owners) { const at = follow(o, 0x5dd, 32); if (at > 0) ownerOf.set(at, u32(o + 8)) }
  const all = bounds.map(p => { const o = ownerOf.get(p.at) ?? (() => { const at = follow(p.at, 0x15b, 12); return at > 0 ? u32(at + 8) : 0 })(); return { ...p, spread: o } }).filter(p => p.spread)
  // InDesign keeps old copies of objects it has rewritten (in free database pages), so a page can be found two or
  // three times, in separate places in the file. The two pages of a facing spread sit side by side in one place.
  // So for each spread: the most pages found together in one place (copies further than two database pages
  // apart are another copy, not another page). Checked on Batch482 (30 Dec 2026, 27 INDT files): a 13-page
  // calendar had read as 22 and a 16-page brochure as 24 before this.
  const bySpread = new Map<number, typeof all>()
  for (const p of all) { const l = bySpread.get(p.spread) ?? []; l.push(p); bySpread.set(p.spread, l) }
  const pages: typeof all = []
  for (const list of bySpread.values()) {
    list.sort((a, z) => a.at - z.at)
    let best: typeof all = [], run: typeof all = []
    for (const p of list) {
      if (run.length && p.at - run[run.length - 1].at > 8192) run = []
      run.push(p)
      if (run.length > best.length) best = [...run]
    }
    pages.push(...best)
  }
  // A file saved many times may keep an old list too: the one that fits the table of objects is the right one.
  let best: IndesignPages | null = null
  for (const list of lists) {
    const on = new Set(list), mine = pages.filter(p => on.has(p.spread)), masters = pages.length - mine.length
    if (!mine.length) continue
    const every = list.every(id => mine.some(p => p.spread === id))
    const order = new Map(list.map((id, n) => [id, n]))
    const sizes = [...mine].sort((a, z) => order.get(a.spread)! - order.get(z.spread)! || a.at - z.at).map(p => [p.w, p.h] as [number, number])
    // Pages per spread, in order. In a facing-pages document the inside spreads have two pages; a part that crosses a
    // database page can't be read, so an inside spread found with one page while most have two counts as two (the
    // answer is then marked not sure, so the card asks the designer to check it).
    const per = list.map(id => mine.filter(p => p.spread === id).length || 1)
    const inside = per.slice(1, -1), facing = inside.length >= 2 && inside.filter(n => n === 2).length > inside.length / 2
    let filled = false
    if (facing) for (let k = 1; k < per.length - 1; k++) if (per[k] === 1) { per[k] = 2; filled = true }
    const count = per.reduce((a, n) => a + n, 0)
    const found: IndesignPages = { count, sizes, sure: every && !filled && mine.length + masters === typed.size }
    if (!best || (found.sure && !best.sure) || (found.sure === best.sure && found.count > best.count)) best = found
  }
  return best
}

/** Page width and height in points, or null when no page is found: the size most pages have. */
export function indesignPageSize(b: Uint8Array): [number, number] | null {
  const read = indesignPages(b)
  const sizes = read?.sizes ?? []
  if (!sizes.length) return looseSize(b)
  const votes = new Map<string, number>()
  for (const s of sizes) { const k = s.map(n => n.toFixed(1)).join('x'); votes.set(k, (votes.get(k) ?? 0) + 1) }
  const top = [...votes].sort((a, z) => z[1] - a[1])[0][0]
  return sizes.find(s => s.map(n => n.toFixed(1)).join('x') === top)!
}
// Without a readable list of spreads: the size that most page bounds in the file agree on.
function looseSize(b: Uint8Array): [number, number] | null {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const votes = new Map<string, { size: [number, number]; n: number }>()
  for (let i = 0; i + 40 <= b.length; i++) {
    // dd 05 00 00 20 00 00 00
    if (b[i] !== 0xdd || b[i + 1] !== 0x05 || b[i + 2] || b[i + 3] || b[i + 4] !== 0x20 || b[i + 5] || b[i + 6] || b[i + 7]) continue
    const top = dv.getFloat64(i + 8, true), left = dv.getFloat64(i + 16, true)
    const w = dv.getFloat64(i + 24, true), h = dv.getFloat64(i + 32, true)
    if (Math.abs(top) > 0.01 || Math.abs(left) > 0.01 || !(w >= 9 && w <= 15552) || !(h >= 9 && h <= 15552)) continue
    const key = `${w.toFixed(2)}x${h.toFixed(2)}`
    const v = votes.get(key)
    if (v) v.n++; else votes.set(key, { size: [w, h], n: 1 })
  }
  let best: { size: [number, number]; n: number } | null = null
  for (const v of votes.values()) if (!best || v.n > best.n) best = v
  return best ? best.size : null
}

// ---- The document's own XMP (title, keywords). An InDesign file is a database of 4096-byte pages, followed by
// "contiguous objects": header GUID (16 bytes), object id, class id, data length, Adler-32 of the data, the data,
// trailer GUID (16) and a copy of the four numbers. The document's XMP is one of those objects, its data being a 4-byte length
// and the packet. The database before it is binary and checksummed page by page, so nothing there may ever be
// changed, and the object's own checksum has to be written again whenever its packet changes: InDesign treats a
// file whose checksum doesn't match as damaged and refuses to open it.
const OBJ_HEAD = [0xde, 0x39, 0x39, 0x79, 0x51, 0x88, 0x4b, 0x6c, 0x8e, 0x63, 0xee, 0xf8, 0xae, 0xe0, 0xdd, 0x38]
const OBJ_TAIL = [0xfd, 0xce, 0xdb, 0x70, 0xf7, 0x86, 0x4b, 0x4f, 0xa4, 0xd3, 0xc7, 0x28, 0xb3, 0x41, 0x71, 0x06]
const PAGE = 4096
export type IndesignXmp = { checksumAt: number; dataStart: number; start: number; end: number } // start/end: the packet itself

export function adler32(b: Uint8Array, from = 0, to = b.length) {
  let a = 1, c = 0
  for (let i = from; i < to;) {
    for (const stop = Math.min(to, i + 3800); i < stop; i++) { a += b[i]; c += a }
    a %= 65521; c %= 65521
  }
  return ((c << 16) | a) >>> 0
}

/** Where the document's own XMP packet is, or null when the file isn't built as expected (then it must not be written). */
export function indesignXmp(b: Uint8Array): IndesignXmp | null {
  if (!isIndesignFile(b) || b.length < PAGE * 2) return null
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  // Two master pages: the one with the higher sequence number is current. Both start with the file GUID.
  const seq = (at: number) => MAGIC.every((v, i) => b[at + i] === v) ? dv.getBigUint64(at + 264, true) : BigInt(-1)
  const master = seq(PAGE) > seq(0) ? PAGE : 0
  if (b[master + 24] !== 1) return null // 1 = little endian, what every current InDesign writes
  let at = dv.getUint32(master + 280, true) * PAGE
  const is = (guid: number[], o: number) => guid.every((v, i) => b[o + i] === v)
  while (at > 0 && at + 64 <= b.length && is(OBJ_HEAD, at)) {
    const len = dv.getUint32(at + 24, true), data = at + 32, end = data + len
    if (end + 32 > b.length || !is(OBJ_TAIL, end)) return null
    const inner = len > 64 ? dv.getUint32(data, true) : 0
    if (inner === len - 4 && String.fromCharCode(...b.subarray(data + 4, data + 20)) === '<?xpacket begin=') return { checksumAt: at + 28, dataStart: data, start: data + 4, end }
    at = end + 32
  }
  return null
}

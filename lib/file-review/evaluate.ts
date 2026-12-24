import type { Box, Issue, Mark, Options, TemplateFacts, TextRun, Word } from './types'
import { classify, displayFamily, type FontLists } from './fonts'
import { brandHits, misspelled, tmHits, yearHits, type BrandHit, type BrandMatcher } from './text'
import { colorName } from './jpeg'
import { hamming } from './image'
import {
  CATEGORY_NAMES, DISCLAIMER_OPTIONS, MAX_TEMPLATE_BYTES, PPI_TOLERANCE, PREVIEW, PRINT_CATEGORIES, PRINT_PPI, PRINT_SIZES,
  SCREEN_CATEGORIES, SCREEN_PPI, SCREEN_SIZES, THUMB, WRONG_EXT,
} from './rules'

type Speller = { correct(w: string): boolean; suggest(w: string): string[] }
export type EvalConfig = {
  brands: BrandMatcher
  allowWords: Set<string>
  fonts: FontLists
  speller: Speller | null
  others: { key: string; hash: string }[] // thumbnails of the other templates in this batch and of earlier reviews
}

const round = (n: number) => Math.round(n)
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`
const list = (a: string[], max = 6) => a.length > max ? `${a.slice(0, max).join(', ')} and ${a.length - max} more` : a.join(', ')

// Where a word sits inside a run of text: the run's box cut by character position (pdf.js gives a box per run).
function wordBox(run: TextRun, start: number, end: number): Box | null {
  if (!run.box) return null
  const len = Math.max(1, run.text.length)
  if (run.layer !== undefined) return run.box // Photoshop: the layer's box
  return { x: run.box.x + run.box.w * start / len, y: run.box.y, w: Math.max(4, run.box.w * (end - start) / len), h: run.box.h }
}
const pageMark = (page: number, box: Box | null): Mark[] => box ? [{ kind: 'page', page, box }] : []
// Word matching against OCR: case, accents and punctuation ignored; one wrong letter allowed in longer words.
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '')
function close(a: string, b: string) {
  if (a === b) return true
  // OCR often stops short of a made-up word ("FABRIC" for "FABRICUO").
  if (b.length >= 5 && a.startsWith(b) && b.length >= a.length * 0.7) return true
  if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false
  let i = 0, j = 0, diff = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue }
    if (++diff > 1) return false
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++ }
  }
  return diff + (a.length - i) + (b.length - j) <= 1
}

export function evaluate(f: TemplateFacts, opts: Options, cfg: EvalConfig): Issue[] {
  const out: Issue[] = []
  const add = (i: Issue) => out.push(i)
  const target = opts.output === 'print' ? PRINT_PPI : SCREEN_PPI
  const ext = f.template?.ext ?? ''

  // ---------- Package ----------
  if (f.error) add({ id: 'read', group: 'technical', level: 'fail', title: 'The package could not be read', detail: f.error })
  if (f.svgOnly) add({ id: 'svg-only', group: 'technical', level: 'info', title: 'SVG checked on its own', detail: 'Only the design was checked. Adobe Stock templates are uploaded as a ZIP with the .ait, .indt or .psdt file, Thumbnail.jpg and Preview1.jpg, so the package rules were not checked.' })
  if (f.kind === 'folder' && !f.svgOnly) add({ id: 'folder', group: 'technical', level: 'info', title: 'Checked as a folder', detail: 'Adobe needs one ZIP per template with only the template file, Thumbnail.jpg and Preview1.jpg inside.' })
  if (f.extras.length) add({ id: 'extras', group: 'technical', level: 'fail', title: `${f.extras.length} extra ${f.extras.length === 1 ? 'file' : 'files'} in the package`, detail: `Adobe rejects a ZIP with anything besides the 3 files: ${list(f.extras)}.` })
  if (!f.template) add({ id: 'no-template', group: 'technical', level: 'fail', title: 'No template file', detail: 'The package needs one .psdt, .ait or .indt file.' })
  if (f.templateCount > 1) add({ id: 'many-templates', group: 'technical', level: 'fail', title: `${f.templateCount} template files`, detail: 'One ZIP holds exactly one template file.' })
  if (f.template) {
    if (WRONG_EXT.test(f.template.name) && !f.svgOnly) add({ id: 'ext', group: 'technical', level: 'fail', title: `Saved as ${ext.toUpperCase()}, not as a template`, detail: 'Photoshop: .psdt (save as PSD, then add "t"). Illustrator: .ait. InDesign: .indt.' })
    if (f.template.bytes > MAX_TEMPLATE_BYTES) add({ id: 'big', group: 'technical', level: 'fail', title: `Template file is ${mb(f.template.bytes)}`, detail: 'The limit is 500 MB.' })
    const app = f.template.app ?? f.doc?.creator ?? ''
    const want = /psdt|psd/.test(ext) ? /photoshop/i : /ait|ai$/.test(ext) ? /illustrator/i : /indt|indd/.test(ext) ? /indesign/i : null
    if (want && app && !want.test(app)) add({ id: 'app', group: 'technical', level: 'warn', title: 'Made in a different app than the file type says', detail: `The file says it was made with ${app}.` })
  }

  // ---------- Thumbnail and preview ----------
  for (const [img, spec, label] of (f.svgOnly ? [] : [[f.thumb, THUMB, 'Thumbnail.jpg'], [f.preview, PREVIEW, 'Preview1.jpg']]) as [typeof f.thumb, typeof THUMB | typeof PREVIEW, string][]) {
    const kind = label === 'Thumbnail.jpg' ? 'thumb' : 'preview'
    if (!img) { add({ id: `${kind}-missing`, group: 'preview', level: 'fail', title: `${label} is missing` }); continue }
    const whole: Mark[] = img.width && img.height ? [{ kind, box: { x: 0, y: 0, w: img.width, h: img.height }, whole: true }] : []
    if (img.name !== label) add({ id: `${kind}-name`, group: 'preview', level: 'fail', title: `Named "${img.name}"`, detail: `The name must be exactly ${label}, with the same capital letters.`, marks: whole })
    if (!img.ok) { add({ id: `${kind}-jpeg`, group: 'preview', level: 'fail', title: `${label} is not a real JPEG` }); continue }
    const sizeOk = kind === 'thumb' ? img.width === THUMB.width && img.height === THUMB.height
      : img.width === PREVIEW.width && img.height >= PREVIEW.minHeight && img.height <= PREVIEW.maxHeight
    if (!sizeOk) add({ id: `${kind}-size`, group: 'preview', level: 'fail', title: `${label} is ${img.width} x ${img.height} px`, detail: kind === 'thumb' ? 'It must be 2048 x 1424 px.' : `It must be 2048 px wide and 1536 to 6144 px high.${img.height * PREVIEW.width / img.width > PREVIEW.maxHeight ? ' It is too tall to be resized: show fewer pages.' : ''}`, marks: whole })
    if (img.components !== 3) add({ id: `${kind}-color`, group: 'preview', level: 'fail', title: `${label} is ${colorName(img.components)}`, detail: 'Thumbnail and preview must be RGB.', marks: whole })
    if (img.ppi == null) add({ id: `${kind}-ppi`, group: 'preview', level: 'warn', title: `${label} has no resolution saved`, detail: 'Save it with at least 72 ppi.', marks: whole })
    else if (img.ppi < spec.minPpi - 0.5) add({ id: `${kind}-ppi`, group: 'preview', level: 'fail', title: `${label} is ${round(img.ppi)} ppi`, detail: 'At least 72 ppi.', marks: whole })
    ocrChecks(img.words, kind, label, cfg, add)
    if (img.ocrFailed) add({ id: `${kind}-ocr`, group: 'preview', level: 'info', title: `Text on ${label} could not be read`, detail: 'Spelling and brand names on this picture were not checked.' })
    for (const [i, logo] of img.logos.entries()) add({ id: `${kind}-logo-${i}`, group: 'ipasset', level: 'fail', title: `Possible logo on ${label}: ${logo.name}`, detail: 'Found by the AI check. Remove it unless it is your own generic design.', marks: [{ kind, box: logo.box }] })
  }

  // ---------- Template file contents ----------
  const d = f.doc
  if (f.notice) add({ id: 'notice', group: 'technical', level: 'info', title: 'Main file not checked', detail: f.notice })
  if (f.template && !d && !f.notice) add({ id: 'unread', group: 'technical', level: 'warn', title: 'The template file could not be opened here', detail: 'Only the package and the JPGs were checked.' })
  if (d) {
    const p0 = d.pages.find(p => p.url)
    const wholePage: Mark[] = p0 ? [{ kind: 'page', page: p0.index, box: { x: 0, y: 0, w: p0.width, h: p0.height }, whole: true }] : []
    if (d.note) add({ id: 'note', group: 'technical', level: 'info', title: 'Read in part', detail: d.note })
    // Color mode
    const want = opts.output === 'print' ? 'CMYK' : 'RGB'
    if (d.colorMode && d.colorMode !== want) add({ id: 'colormode', group: 'technical', level: 'fail', title: `${opts.output === 'print' ? 'Print' : 'Digital'} template in ${d.colorMode}`, detail: `${opts.output === 'print' ? 'Print templates must be CMYK at 300 ppi.' : 'Screen and digital templates must be RGB at 150 ppi.'}`, marks: wholePage })
    if (!d.colorMode) add({ id: 'colormode-unknown', group: 'technical', level: 'warn', title: 'Color mode could not be read from the file', detail: `Check that it is ${want}.` })
    // Document resolution (Photoshop)
    if (d.docPpi != null) {
      if (d.docPpi < target * PPI_TOLERANCE) add({ id: 'docppi', group: 'technical', level: 'fail', title: `Document is ${round(d.docPpi)} ppi`, detail: `${opts.output === 'print' ? 'Print' : 'Digital'} templates must be ${target} ppi.`, marks: wholePage })
      else if (d.docPpi > target * 1.05) add({ id: 'docppi-high', group: 'technical', level: 'warn', title: `Document is ${round(d.docPpi)} ppi`, detail: `Adobe asks for ${target} ppi for ${opts.output === 'print' ? 'print' : 'digital'} templates.` })
    }
    // Placed images below the needed resolution, marked where they sit.
    const low = d.images.filter(i => i.ppi < target * PPI_TOLERANCE)
    for (const [k, im] of low.entries()) add({ id: `img-ppi-${k}`, group: 'technical', level: 'fail', title: `Low-resolution image: ${round(im.ppi)} ppi`, detail: `${im.name}${im.hidden ? ' (in a hidden layer)' : ''}${im.outside === 'fully' ? ' (outside the artboard)' : ''} is drawn at ${round(im.ppi)} ppi. It needs ${target} ppi. Use a bigger image or place it smaller.`, marks: pageMark(im.page, im.box) })
    // Images in hidden layers, read from Illustrator's own data (not drawn, so they have no place on the page).
    const aiHidden = (d.aiRasters ?? []).filter(r => r.hidden)
    const aiLow = d.images.some(i => i.hidden) ? [] : (d.aiRasters ?? []).filter(r => r.hidden && r.ppi != null && r.ppi < target * PPI_TOLERANCE)
    for (const [k, r] of aiLow.entries()) add({ id: `ai-ppi-${k}`, group: 'technical', level: 'fail', title: `Low-resolution hidden image: ${round(r.ppi!)} ppi`, detail: `${r.width} x ${r.height} px in layer "${r.layer}". It needs ${target} ppi.`, marks: wholePage })
    // Hidden images and layers. Adobe customers get every layer, so nothing may be hidden in the file.
    const hiddenImgs = d.images.filter(i => i.hidden)
    for (const [k, im] of hiddenImgs.entries()) add({ id: `hidden-img-${k}`, group: 'technical', level: 'fail', title: `Hidden image${im.layer ? ` in layer "${im.layer}"` : ''}`, detail: `${im.name} sits in a layer that is switched off. Delete it or make the layer visible, and check it for logos and resolution.`, marks: pageMark(im.page, im.box) })
    if (!hiddenImgs.length && aiHidden.length) add({ id: 'hidden-img-ai', group: 'technical', level: 'fail', title: `${aiHidden.length} hidden ${aiHidden.length === 1 ? 'image' : 'images'}`, detail: `In switched-off layers: ${list(aiHidden.map(r => `${r.width} x ${r.height} px in "${r.layer}"`), 4)}. Delete them or make the layers visible.`, marks: wholePage })
    if (d.hiddenLayers?.length) add({ id: 'hidden-layers', group: 'technical', level: 'fail', title: `${d.hiddenLayers.length} hidden ${d.hiddenLayers.length === 1 ? 'layer' : 'layers'}`, detail: `Switched off: ${list(d.hiddenLayers)}. Delete hidden layers or make them visible before upload.`, marks: wholePage })
    // Images outside the artboard, fully or partly (clipped images must sit fully inside the artboard).
    // An image fully off the artboard is marked as a strip along the artboard edge it lies beyond.
    const edge = (im: typeof d.images[number]): Mark[] => {
      const pg = d.pages[im.page]
      if (!im.box || !pg || im.outside !== 'fully') return pageMark(im.page, im.box)
      const b = im.box, W = pg.width, H = pg.height, t = Math.max(6, Math.min(W, H) * 0.04)
      const y = Math.min(Math.max(b.y, 0), H - t), x = Math.min(Math.max(b.x, 0), W - t)
      const h = Math.max(t, Math.min(b.y + b.h, H) - y), w = Math.max(t, Math.min(b.x + b.w, W) - x)
      const box = b.x >= W ? { x: W - t, y, w: t, h } : b.x + b.w <= 0 ? { x: 0, y, w: t, h } : b.y >= H ? { x, y: H - t, w, h: t } : { x, y: 0, w, h: t }
      return [{ kind: 'page', page: im.page, box }]
    }
    for (const [k, im] of d.images.filter(i => i.outside).entries()) add({ id: `outside-img-${k}`, group: 'technical', level: 'fail', title: im.outside === 'fully' ? 'Image outside the artboard' : 'Image goes past the artboard edge', detail: im.outside === 'fully' ? `${im.name} sits off the artboard. Delete it.` : `${im.name} reaches outside the artboard. Keep every image, also when it is masked, fully inside the artboard.`, marks: edge(im) })
    if (d.unusedImages?.length) add({ id: 'unused-img', group: 'technical', level: 'warn', title: `${d.unusedImages.length} ${d.unusedImages.length === 1 ? 'image is' : 'images are'} in the file but not on any artboard`, detail: `${list(d.unusedImages.map(u => `${u.width} x ${u.height} px ${u.color}`), 4)}. They may be hidden, off the artboard or left over. Check and delete them.`, marks: wholePage })
    // Embedded images in the wrong color mode.
    if (d.imageColors) {
      const c = d.imageColors
      if (want === 'CMYK' && c.RGB) add({ id: 'img-rgb', group: 'technical', level: 'fail', title: `${c.RGB} RGB ${c.RGB === 1 ? 'image' : 'images'} in a CMYK template`, detail: 'Convert every image to CMYK for print templates.', marks: wholePage })
      if (want === 'RGB' && c.CMYK) add({ id: 'img-cmyk', group: 'technical', level: 'fail', title: `${c.CMYK} CMYK ${c.CMYK === 1 ? 'image' : 'images'} in an RGB template`, detail: 'Convert every image to RGB for digital templates.', marks: wholePage })
      if (c.Spot) add({ id: 'img-spot', group: 'technical', level: 'fail', title: `${c.Spot} ${c.Spot === 1 ? 'image uses' : 'images use'} a spot color`, detail: 'Images must use the document color mode, not spot colors.', marks: wholePage })
    }
    if (d.links.length) add({ id: 'links', group: 'technical', level: 'fail', title: `${d.links.length} linked ${d.links.length === 1 ? 'file' : 'files'}`, detail: `Linked images don't reach customers. Embed them: ${list(d.links)}.`, marks: d.images.some(i => i.linked && i.box) ? d.images.filter(i => i.linked && i.box).flatMap(i => pageMark(i.page, i.box)) : wholePage })
    if (d.indtImages?.length) {
      const emb = d.indtImages.filter(i => !i.linked), lnk = d.indtImages.filter(i => i.linked)
      add({ id: 'indt-images', group: 'technical', level: 'info', title: `${d.indtImages.length} ${d.indtImages.length === 1 ? 'image' : 'images'} found in the INDT`, detail: [lnk.length ? `Linked: ${list(lnk.map(i => i.name + (i.ppi ? ` (${round(i.ppi)} ppi)` : '')))}.` : '', emb.length ? `Embedded: ${list(emb.map(i => `${i.width} x ${i.height} px ${i.color}`))}.` : '', 'Empty image frames hold no picture and are not counted. Without a PDF export the images can\u2019t be shown on the pages, so check each one for logos and resolution.'].filter(Boolean).join(' ') })
    }
    for (const [k, n] of d.nestedSmart.entries()) add({ id: `nested-${k}`, group: 'technical', level: 'fail', title: `Nested Smart Object: ${n.layer}`, detail: 'A Smart Object inside a Smart Object is not allowed.', marks: pageMark(n.page, n.box) })
    if (d.outside.length) add({ id: 'outside', group: 'technical', level: 'fail', title: `${d.outside.length} ${d.outside.length === 1 ? 'layer' : 'layers'} outside the artboards`, detail: `Nothing may sit outside the artboards: ${list(d.outside.map(o => o.layer))}.` })
    const usedSpots = (d.artSpots ?? []).map(n => n.toLowerCase())
    if (d.spotSwatches.length) add({ id: 'spot', group: 'technical', level: 'fail', title: 'Spot or Pantone swatches', detail: `Not allowed: ${list(d.spotSwatches.map(n => usedSpots.includes(n.toLowerCase()) ? `${n} (used in the artwork)` : n))}. Change them to ${want} process colors.`, marks: wholePage })
    const artOnly = (d.artSpots ?? []).filter(n => !d.spotSwatches.some(s => s.toLowerCase() === n.toLowerCase()))
    if (artOnly.length) add({ id: 'spot-art', group: 'technical', level: 'fail', title: 'Spot colors used in the artwork', detail: `The design itself is colored with: ${list(artOnly)}. Change them to ${want} process colors.`, marks: wholePage })
    if (d.swatchModeMismatch.length) add({ id: 'swatch-mode', group: 'technical', level: 'fail', title: 'Swatches in the wrong color mode', detail: `${want} templates may only have ${want} swatches: ${list(d.swatchModeMismatch)}.`, marks: wholePage })
    if (/indt/.test(ext) && d.pageCount > 20) add({ id: 'pages', group: 'technical', level: 'warn', title: `${d.pageCount} pages`, detail: 'Adobe suggests keeping to about 20 pages.' })
    // Sizes
    const odd: string[] = []
    for (const s of d.sizes) {
      if (opts.output === 'print' && s.wMm && s.hMm) {
        const fits = PRINT_SIZES.some(p => [[p.w, p.h], [p.h, p.w]].some(([w, h]) => [0, 6, 6.35].some(b => Math.abs(s.wMm! - (w + b)) <= 1.2 && Math.abs(s.hMm! - (h + b)) <= 1.2)))
        if (!fits) odd.push(`${s.label}: ${s.wMm.toFixed(1)} x ${s.hMm.toFixed(1)} mm`)
      } else if (opts.output === 'screen' && s.wPx && s.hPx && d.source === 'psd') {
        if (!SCREEN_SIZES.some(p => p.w === s.wPx && p.h === s.hPx)) odd.push(`${s.label}: ${s.wPx} x ${s.hPx} px`)
      }
    }
    if (odd.length) add({ id: 'sizes', group: 'technical', level: 'warn', title: `${odd.length === 1 ? 'Size' : `${odd.length} sizes`} not in the common size list`, detail: `${list(odd, 4)}. Adobe asks for standard paper and screen sizes.`, marks: wholePage })

    // Fonts
    const seen = new Map<string, { marks: Mark[]; type: string }>()
    for (const fu of d.fonts) {
      const e = seen.get(fu.name) ?? { marks: [], type: '' }
      e.marks.push(...fu.boxes.map(b => ({ kind: 'page' as const, page: b.page, box: b.box })))
      seen.set(fu.name, e)
    }
    if (!seen.size && d.texts.length === 0) add({ id: 'no-fonts', group: 'fonts', level: 'info', title: 'No live text found in the file', detail: 'If the design has text, check it is not outlined (outlined text is refused).' })
    // One problem per family, however many of its styles are used.
    const families = new Map<string, { name: string; status: ReturnType<typeof classify>; marks: Mark[] }>()
    for (const [name, e] of seen) {
      const status = classify(name, cfg.fonts, e.type), k = `${displayFamily(name)}|${status}`
      const x = families.get(k) ?? { name, status, marks: [] }
      x.marks.push(...e.marks); families.set(k, x)
    }
    for (const { name, status, marks: every } of families.values()) {
      const fam = displayFamily(name)
      const marks = every.slice(0, 40)
      if (status === 'system') add({ id: `font-${status}-${fam}`, group: 'fonts', level: 'fail', title: `System font: ${fam}`, detail: 'Only Arial is allowed among system fonts. Use an Adobe Font.', marks })
      else if (status === 'variable') add({ id: `font-${status}-${fam}`, group: 'fonts', level: 'fail', title: `Variable font: ${fam}`, detail: 'Variable fonts are not allowed, even from Adobe Fonts. Use a static style of the family.', marks })
      else if (status === 'not-adobe') add({ id: `font-${status}-${fam}`, group: 'fonts', level: 'fail', title: `Not an Adobe Font: ${fam}`, detail: 'Not found on fonts.adobe.com. Use an Adobe Font.', marks, approve: { kind: 'font', value: name } })
      else if (status === 'unknown') add({ id: `font-${status}-${fam}`, group: 'fonts', level: 'fail', title: `Not confirmed as an Adobe Font: ${fam}`, detail: 'It could not be found on fonts.adobe.com, so it counts as not allowed. If it is an Adobe Font, approve it.', marks, approve: { kind: 'font', value: name } })
    }

    if (d.noPdfContent) add({ id: 'no-pdf-content', group: 'technical', level: 'fail', title: 'Saved without "Create PDF Compatible File"', detail: 'The file only shows Illustrator’s white placeholder page, so the design can’t be previewed or checked (and other apps can’t open it). In Illustrator: File > Save As, Illustrator Template, turn on "Create PDF Compatible File", save, and check it again.' })
    // InDesign: fonts that were missing when the file was saved (InDesign substitutes them, Adobe refuses the file).
    const missingFam = new Map<string, string[]>()
    for (const full of d.missingFonts ?? []) { const fam = displayFamily(full); missingFam.set(fam, [...(missingFam.get(fam) ?? []), full]) }
    for (const [fam, styles] of missingFam) add({ id: `font-missing-${fam}`, group: 'fonts', level: 'fail', title: `Missing font: ${fam}`, detail: `Not installed when the file was saved (${list(styles)}), so InDesign shows it in pink and uses another font. Install it from Adobe Fonts or change the text to an Adobe Font, then save again.` })

    // Text in the file: spelling, brands, years.
    const spell = new Map<string, { marks: Mark[]; suggest: string[] }>()
    const brand = new Map<string, { hit: BrandHit; marks: Mark[] }>(), years = new Map<string, Mark[]>(), tm = new Map<string, Mark[]>()
    const addBrand = (h: BrandHit, marks: Mark[]) => { const e = brand.get(h.brand) ?? { hit: h, marks: [] }; e.marks.push(...marks); brand.set(h.brand, e) }
    // Text with no place on a page (InDesign read without a PDF): the same words are looked up in what was read from
    // Thumbnail.jpg and Preview1.jpg, so the red marks show on those pictures of the pages instead.
    const ocr = [...(f.thumb?.words ?? []).map(w => ({ kind: 'thumb' as const, w })), ...(f.preview?.words ?? []).map(w => ({ kind: 'preview' as const, w }))]
    const onImages = (text: string): Mark[] => {
      if (!ocr.length) return []
      const want = text.split(/\s+/).map(norm).filter(s => s.length >= 2)
      if (!want.length) return []
      return ocr.filter(o => { const n = norm(o.w.text); return n.length >= 2 && want.some(x => close(x, n)) }).slice(0, 30).map(o => ({ kind: o.kind, box: o.w.box }))
    }
    // ...and also with a short quote.
    const where = new Map<string, string[]>()
    const quote = (k: string, run: TextRun, start: number, end: number) => {
      if (run.box) return
      const line = run.text.slice(Math.max(0, run.text.lastIndexOf('\n', start - 1) + 1), (run.text.indexOf('\n', end) + 1 || run.text.length + 1) - 1)
      const s = line.length > 90 ? `…${line.slice(Math.max(0, start - (run.text.lastIndexOf('\n', start - 1) + 1) - 40)).slice(0, 90)}…` : line
      const q = where.get(k) ?? []
      if (q.length < 3 && !q.includes(s)) q.push(s)
      where.set(k, q)
    }
    const at = (k: string) => { const q = where.get(k); return q?.length ? ` In the text: ${q.map(s => `"${s.trim()}"`).join(', ')}.` : '' }
    for (const run of d.texts) {
      if (cfg.speller) for (const m of misspelled(run.text, cfg.speller, cfg.allowWords)) {
        const e = spell.get(m.word.toLowerCase()) ?? { marks: [], suggest: m.suggest }
        e.marks.push(...(run.box ? pageMark(run.page, wordBox(run, m.start, m.end)) : onImages(m.word)))
        quote(`s:${m.word.toLowerCase()}`, run, m.start, m.end)
        spell.set(m.word.toLowerCase(), e)
      }
      for (const h of brandHits(run.text, cfg.brands)) { addBrand(h, run.box ? pageMark(run.page, wordBox(run, h.start, h.end)) : onImages(run.text.slice(h.start, h.end))); quote(`b:${h.brand}`, run, h.start, h.end) }
      if (run.layer) for (const h of brandHits(run.layer, cfg.brands)) addBrand(h, pageMark(run.page, run.box))
      for (const h of tmHits(run.text)) tm.set(h.sign, [...(tm.get(h.sign) ?? []), ...pageMark(run.page, wordBox(run, h.start, h.end))])
      for (const h of tmHits(run.text)) quote(`t:${h.sign}`, run, h.start, h.end)
      for (const h of yearHits(run.text)) quote(`y:${h.year}`, run, h.start, h.end)
      for (const h of yearHits(run.text)) years.set(h.year, [...(years.get(h.year) ?? []), ...(run.box ? pageMark(run.page, wordBox(run, h.start, h.end)) : onImages(h.year))])
    }
    // A brand name is reported as a brand, not also as a spelling mistake.
    for (const [, { hit, marks: _m }] of brand) for (const w of hit.brand.toLowerCase().split(/[^\p{L}\p{N}]+/u)) spell.delete(w)
    if (!cfg.speller && d.texts.length) add({ id: 'speller', group: 'iptext', level: 'info', title: 'Spelling was not checked', detail: 'The English dictionary could not be loaded.' })
    for (const [w, e] of spell) add({ id: `spell-${w}`, group: 'iptext', level: 'fail', title: `Spelling: "${w}"`, detail: (e.suggest.length ? `Did you mean ${e.suggest.map(s => `"${s}"`).join(', ')}?` : 'Not in the English dictionary.') + at(`s:${w}`), marks: e.marks, approve: { kind: 'word', value: w } })
    for (const [b, { hit, marks }] of brand) add(hit.common
      ? { id: `brand-${b}`, group: 'iptext', level: 'warn', title: `Possible brand name: ${b}`, detail: `"${b}" is a brand (${hit.category}) and also an everyday word. If it means the brand here, change it.${at(`b:${b}`)}`, marks }
      : { id: `brand-${b}`, group: 'iptext', level: 'fail', title: `Brand name: ${b}`, detail: `${hit.category}. Brand, product and character names are not allowed in template text or layer names. Use generic words.${at(`b:${b}`)}`, marks })
    for (const [sign, marks] of tm) add({ id: `tm-${sign}`, group: 'iptext', level: 'fail', title: `Trademark sign ${sign} in the text`, detail: `A trademark or registered sign points to a real brand. Remove it.${at(`t:${sign}`)}`, marks })
    for (const [y, marks] of years) add({ id: `year-${y}`, group: 'iptext', level: 'warn', title: `Real year: ${y}`, detail: `Adobe asks for 20XX so the template stays current.${at(`y:${y}`)}`, marks })
    for (const [k, logo] of (d.logos ?? []).entries()) add({ id: `doc-logo-${k}`, group: 'ipasset', level: 'fail', title: `Possible logo: ${logo.name}`, detail: logo.source ? `Found by the AI check in ${logo.source}.` : 'Found by the AI check on the page.', marks: [{ kind: 'page', page: logo.page, box: logo.box }] })
  }
  // Names
  const names = [f.key, f.template?.name ?? '']
  for (const n of names) for (const h of brandHits(n.replace(/[_-]+/g, ' '), cfg.brands)) if (!h.common) add({ id: `name-brand-${h.brand}-${n}`, group: 'iptext', level: 'fail', title: `Brand name in the file name: ${h.brand}`, detail: n })

  // ---------- Similar ----------
  const hash = f.thumb?.hash ?? f.preview?.hash
  if (hash) {
    // The same template as a folder and later as its ZIP is one template, not a look-alike.
    const same = (k: string) => k.replace(/\.zip$/i, '').toLowerCase()
    const close = cfg.others.filter(o => same(o.key) !== same(f.key) && hamming(o.hash, hash) <= 6)
    if (close.length) add({ id: 'similar', group: 'similar', level: 'warn', title: `Looks almost the same as ${close.length === 1 ? 'another template' : `${close.length} other templates`}`, detail: list(close.map(c => c.key)) })
  }

  // ---------- Category ----------
  if (opts.category) {
    if (opts.output === 'print' && SCREEN_CATEGORIES.has(opts.category)) add({ id: 'cat', group: 'metadata', level: 'warn', title: `Category ${opts.category} (${CATEGORY_NAMES[opts.category]}) is a screen category`, detail: 'The template is set to print.' })
    if (opts.output === 'screen' && PRINT_CATEGORIES.has(opts.category)) add({ id: 'cat', group: 'metadata', level: 'warn', title: `Category ${opts.category} (${CATEGORY_NAMES[opts.category]}) is a print category`, detail: 'The template is set to digital.' })
  }
  return out
}

function ocrChecks(words: Word[], kind: 'thumb' | 'preview', label: string, cfg: EvalConfig, add: (i: Issue) => void) {
  if (!words.length) return
  // OCR can misread, so spelling found on pictures is a warning; only confident words are checked.
  const good = words.filter(w => w.confidence >= 80)
  const spell = new Map<string, Mark[]>()
  if (cfg.speller) for (const w of good) for (const m of misspelled(w.text, cfg.speller, cfg.allowWords)) spell.set(m.word.toLowerCase(), [...(spell.get(m.word.toLowerCase()) ?? []), { kind, box: w.box }])
  for (const h of brandHits(words.map(w => w.text).join(' '), cfg.brands)) for (const w of h.brand.toLowerCase().split(/[^\p{L}\p{N}]+/u)) spell.delete(w)
  for (const [w, marks] of spell) add({ id: `${kind}-spell-${w}`, group: 'preview', level: 'warn', title: `Spelling on ${label}: "${w}"`, detail: 'Read from the picture, so check it yourself.', marks, approve: { kind: 'word', value: w } })
  // Brands: join the words so names of two words ("Google Play") are found too.
  const line = words.map(w => w.text).join(' ')
  let pos = 0
  const at = words.map(w => { const s = pos; pos += w.text.length + 1; return { s, e: s + w.text.length, w } })
  const brand = new Map<string, Mark[]>()
  const common = new Set<string>()
  for (const h of brandHits(line, cfg.brands)) {
    if (h.common) common.add(h.brand)
    for (const a of at) if (a.e > h.start && a.s < h.end) brand.set(h.brand, [...(brand.get(h.brand) ?? []), { kind, box: a.w.box }])
  }
  for (const [b, marks] of brand) add(common.has(b)
    ? { id: `${kind}-brand-${b}`, group: 'iptext', level: 'warn', title: `Possible brand name on ${label}: ${b}`, detail: 'Also an everyday word. If it means the brand here, change it.', marks }
    : { id: `${kind}-brand-${b}`, group: 'iptext', level: 'fail', title: `Brand name on ${label}: ${b}`, marks })
  const years = new Map<string, Mark[]>()
  for (const w of good) for (const h of yearHits(w.text)) years.set(h.year, [...(years.get(h.year) ?? []), { kind, box: w.box }])
  for (const [y, marks] of years) add({ id: `${kind}-year-${y}`, group: 'iptext', level: 'warn', title: `Real year on ${label}: ${y}`, detail: 'Adobe asks for 20XX.', marks })
}

// ---------- Metadata CSV ----------
export type CsvRow = Record<string, string>
export function parseCsv(text: string): { header: string[]; rows: CsvRow[] } {
  const rows: string[][] = []
  let cur: string[] = [], cell = '', q = false
  const t = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += c; continue }
    if (c === '"') q = true
    else if (c === ',') { cur.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; cur.push(cell); rows.push(cur); cur = []; cell = '' }
    else cell += c
  }
  if (cell || cur.length) { cur.push(cell); rows.push(cur) }
  const header = (rows.shift() ?? []).map(h => h.trim())
  return { header, rows: rows.filter(r => r.some(c => c.trim())).map(r => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()]))) }
}
const col = (row: CsvRow, ...names: string[]) => { for (const n of names) { const k = Object.keys(row).find(h => h.toLowerCase() === n.toLowerCase()); if (k) return row[k] } return '' }

export function csvFileIssues(text: string, bytes: number): Issue[] {
  const out: Issue[] = []
  const { header, rows } = parseCsv(text)
  if (bytes > 1024 * 1024) out.push({ id: 'csv-size', group: 'metadata', level: 'fail', title: 'CSV is over 1 MB' })
  if (rows.length > 5000) out.push({ id: 'csv-rows', group: 'metadata', level: 'fail', title: `${rows.length} rows`, detail: 'The limit is 5,000 rows.' })
  if (/\uFFFD/.test(text)) out.push({ id: 'csv-utf8', group: 'metadata', level: 'fail', title: 'CSV is not saved as UTF-8', detail: 'Save it as "CSV UTF-8".' })
  for (const need of ['Filename', 'Title', 'Keywords']) if (!header.some(h => h.toLowerCase() === need.toLowerCase())) out.push({ id: `csv-col-${need}`, group: 'metadata', level: 'fail', title: `CSV has no "${need}" column` })
  return out
}

export function rowIssues(row: CsvRow | null, f: TemplateFacts, opts: Options, allRows: CsvRow[]): Issue[] {
  const out: Issue[] = []
  if (!row) { out.push({ id: 'csv-row', group: 'metadata', level: 'fail', title: 'No row for this template in the CSV', detail: `The Filename must be exactly "${f.key}${f.kind === 'zip' ? '' : '.zip'}".` }); return out }
  const file = col(row, 'Filename')
  const zipName = f.kind === 'zip' ? f.key : `${f.key}.zip`
  if (file !== zipName) out.push({ id: 'csv-file', group: 'metadata', level: 'fail', title: 'Filename does not match the ZIP', detail: `CSV: "${file}". ZIP: "${zipName}".` })
  const title = col(row, 'Title')
  if (!title) out.push({ id: 'csv-title', group: 'metadata', level: 'fail', title: 'Title is empty' })
  else {
    if (title.length > 70) out.push({ id: 'csv-title-len', group: 'metadata', level: 'fail', title: `Title is ${title.length} characters`, detail: 'At most 70.' })
    if (/[,;"<>|{}[\]\\]/.test(title)) out.push({ id: 'csv-title-chars', group: 'metadata', level: 'fail', title: 'Title has commas or special characters' })
    const small = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'the', 'to', 'up', 'with', 'vs'])
    const notTitle = title.split(/\s+/).some((w, i) => /^[a-z]/.test(w) && !(i > 0 && small.has(w)))
    if (notTitle) out.push({ id: 'csv-title-case', group: 'metadata', level: 'warn', title: 'Title is not in Title Case' })
    if (!/template|layout|mockup|infographic|kit|set|deck|flyer|poster|brochure|card|invitation|resume|menu|calendar|planner|banner|presentation|magazine|catalog|post|story|ui/i.test(title)) out.push({ id: 'csv-title-type', group: 'metadata', level: 'warn', title: 'Title does not name the template type', detail: 'Adobe asks to include the type, such as Layout, Mockup or Infographic.' })
    if (allRows.filter(r => col(r, 'Title').toLowerCase() === title.toLowerCase()).length > 1) out.push({ id: 'csv-title-dup', group: 'similar', level: 'warn', title: 'Same title as another template', detail: 'Each template needs its own title.' })
  }
  const kw = col(row, 'Keywords').split(',').map(k => k.trim()).filter(Boolean)
  if (kw.length < 5 || kw.length > 49) out.push({ id: 'csv-kw-count', group: 'metadata', level: 'fail', title: `${kw.length} keywords`, detail: 'Between 5 and 49.' })
  const dupes = kw.filter((k, i) => kw.findIndex(x => x.toLowerCase() === k.toLowerCase()) !== i)
  if (dupes.length) out.push({ id: 'csv-kw-dup', group: 'metadata', level: 'fail', title: 'Repeated keywords', detail: list([...new Set(dupes)]) })
  const cat = col(row, 'Template Category', 'Category')
  if (cat && !CATEGORY_NAMES[cat]) out.push({ id: 'csv-cat', group: 'metadata', level: 'fail', title: `Category "${cat}" is not an Adobe template category number` })
  if (cat && opts.output === 'print' && SCREEN_CATEGORIES.has(cat)) out.push({ id: 'csv-cat-out', group: 'metadata', level: 'fail', title: `Category ${cat} is for screen templates`, detail: 'This template is print.' })
  if (cat && opts.output === 'screen' && PRINT_CATEGORIES.has(cat)) out.push({ id: 'csv-cat-out', group: 'metadata', level: 'fail', title: `Category ${cat} is for print templates`, detail: 'This template is digital.' })
  const cs = col(row, 'Colorspace', 'Color Space').toUpperCase()
  if (cs && f.doc?.colorMode && cs !== f.doc.colorMode) out.push({ id: 'csv-cs', group: 'metadata', level: 'fail', title: `CSV says ${cs}, the file is ${f.doc.colorMode}` })
  if (!cs) out.push({ id: 'csv-cs-empty', group: 'metadata', level: 'fail', title: 'Colorspace is empty' })
  const size = col(row, 'Template Size', 'Size')
  if (!size) out.push({ id: 'csv-size-empty', group: 'metadata', level: 'fail', title: 'Template Size is empty' })
  const pages = col(row, 'Number of Pages or Options', 'Number of Pages', 'Pages')
  const n = Number(pages.match(/\d+/)?.[0] ?? 0)
  if (!pages) out.push({ id: 'csv-pages-empty', group: 'metadata', level: 'fail', title: 'Number of pages is empty' })
  else if (n && f.doc?.pageCount && n !== f.doc.pageCount && /page/i.test(pages)) out.push({ id: 'csv-pages', group: 'metadata', level: 'warn', title: `CSV says ${n} pages, the file has ${f.doc.pageCount}` })
  const disc = col(row, 'Disclaimers', 'Disclaimer')
  if (disc && !DISCLAIMER_OPTIONS.some(o => disc.toLowerCase().startsWith(o.toLowerCase().slice(0, 30)))) out.push({ id: 'csv-disc', group: 'metadata', level: 'fail', title: 'Disclaimer is not one of Adobe’s two options' })
  return out
}

// What kind of design a template is (story, flyer, brochure...), worked out from facts the AI can't see in a
// preview picture: the size and page count read from the file, and the name the designer gave the folder or file.
// A preview often shows all pages side by side, which made a set of stories look like presentation slides.
export type FormatInput = { size?: string; folder?: string; file?: string }
export type DesignFormat = {
  label: string        // "social media story", '' when nothing is known
  sure: boolean        // the designer's own name says so: the title must name this type
  facts: string[]      // told to the AI
  banned: Set<string>  // single words of other kinds of design that must not be in the title or keywords
}

type Kind = { id: string; label: string; re: RegExp; own: string[] } // own: type words that may stay beside this type
const KINDS: Kind[] = [
  { id: 'story', label: 'social media story', re: /\b(?:stor(?:y|ie|ies|is|ys))\b/g, own: ['story', 'post', 'banner'] },
  { id: 'post', label: 'social media post', re: /\b(?:posts?|carousels?|feeds?|social media(?! stor))\b/g, own: ['story', 'post', 'banner', 'carousel'] },
  { id: 'presentation', label: 'presentation', re: /\b(?:presentations?|slides?|slide ?deck|pitch ?deck|deck|keynote|power ?point|pptx?)\b/g, own: ['presentation', 'portfolio', 'proposal', 'profile', 'report'] },
  { id: 'card', label: 'business card', re: /\b(?:business|visiting|name) cards?\b/g, own: ['card', 'stationery'] },
  { id: 'flyer', label: 'flyer', re: /\b(?:flyers?|fliers?|leaflets?|handouts?)\b/g, own: ['flyer', 'poster'] },
  { id: 'poster', label: 'poster', re: /\bposters?\b/g, own: ['flyer', 'poster', 'banner'] },
  { id: 'brochure', label: 'brochure', re: /\b(?:brochures?|(?:bi|tri) ?folds?|booklets?|prospectus)\b/g, own: ['brochure', 'catalog', 'profile', 'portfolio', 'proposal', 'report', 'leaflet'] },
  { id: 'magazine', label: 'magazine', re: /\bmagazines?\b/g, own: ['magazine', 'lookbook', 'editorial', 'brochure', 'catalog'] },
  { id: 'lookbook', label: 'lookbook', re: /\blook ?books?\b/g, own: ['magazine', 'lookbook', 'brochure', 'catalog', 'portfolio'] },
  { id: 'catalog', label: 'catalog', re: /\b(?:catalog(?:ue)?s?)\b/g, own: ['catalog', 'brochure', 'magazine', 'lookbook'] },
  { id: 'profile', label: 'company profile', re: /\bcompany profiles?\b/g, own: ['profile', 'brochure', 'report', 'portfolio', 'proposal'] },
  { id: 'report', label: 'annual report', re: /\bannual reports?\b/g, own: ['report', 'brochure', 'profile', 'proposal'] },
  { id: 'proposal', label: 'proposal', re: /\bproposals?\b/g, own: ['proposal', 'brochure', 'report', 'profile', 'portfolio', 'presentation'] },
  { id: 'portfolio', label: 'portfolio', re: /\bportfolios?\b/g, own: ['portfolio', 'brochure', 'profile', 'lookbook', 'presentation', 'proposal', 'resume', 'magazine'] },
  { id: 'resume', label: 'resume', re: /\b(?:resumes?|cv|curriculum vitae)\b/g, own: ['resume', 'portfolio', 'profile'] },
  { id: 'certificate', label: 'certificate', re: /\b(?:certificates?|diplomas?)\b/g, own: ['certificate'] },
  { id: 'invitation', label: 'invitation', re: /\b(?:invitations?|invites?|invitation cards?)\b/g, own: ['invitation', 'card'] },
  { id: 'menu', label: 'menu', re: /\bmenus?\b/g, own: ['menu', 'flyer', 'brochure', 'card'] },
  { id: 'invoice', label: 'invoice', re: /\binvoices?\b/g, own: ['invoice', 'stationery', 'letterhead'] },
  { id: 'letterhead', label: 'letterhead', re: /\bletter ?heads?\b/g, own: ['letterhead', 'stationery', 'invoice'] },
  { id: 'rollup', label: 'roll up banner', re: /\b(?:roll ?-?up|x ?-?banner|stand(?:ee|y)?)\b(?: banners?)?/g, own: ['banner', 'poster'] },
  { id: 'banner', label: 'banner', re: /\b(?:banners?|billboards?)\b/g, own: ['banner', 'poster', 'post'] },
  { id: 'newsletter', label: 'newsletter', re: /\bnewsletters?\b/g, own: ['newsletter', 'magazine', 'newspaper'] },
  { id: 'calendar', label: 'calendar', re: /\bcalend[ae]rs?\b/g, own: ['calendar', 'planner'] },
  { id: 'planner', label: 'planner', re: /\bplanners?\b/g, own: ['planner', 'calendar'] },
  { id: 'ebook', label: 'ebook', re: /\be-? ?books?\b/g, own: ['ebook', 'book', 'brochure', 'magazine'] },
  { id: 'landing', label: 'landing page', re: /\b(?:landing pages?|web ?sites?|web ?pages?)\b/g, own: [] },
  { id: 'infographic', label: 'infographic', re: /\binfo ?-?graphics?\b/g, own: ['infographic', 'presentation', 'poster'] },
  // Added from Batch482 (30 Dec 2026): kinds the team makes that had no type before.
  { id: 'signature', label: 'email signature', re: /\be-? ?mail signatures?\b/g, own: ['signature'] },
  { id: 'mobileui', label: 'mobile app ui', re: /\b(?:(?:mobile )?app (?:ui|ux|wireframes?|screens?)|ui ?kits?|mobile (?:ui|ux|wireframes?))\b/g, own: ['wireframe', 'kit'] },
  { id: 'moodboard', label: 'mood board', re: /\bmood ?boards?\b/g, own: ['moodboard', 'presentation', 'portfolio', 'collage'] },
  { id: 'newspaper', label: 'newspaper', re: /\bnews ?papers?\b/g, own: ['newspaper', 'newsletter', 'magazine'] },
  { id: 'tshirt', label: 't-shirt design', re: /\b(?:t-? ?shirts?|tees?|tee shirts?)\b(?: designs?)?/g, own: ['tshirt', 'apparel'] },
]
// The words that name each kind of design.
const WORDS: Record<string, string[]> = {
  story: ['story', 'stories'], post: ['post', 'posts'], carousel: ['carousel'], banner: ['banner', 'banners', 'billboard'],
  presentation: ['presentation', 'presentations', 'slide', 'slides', 'slideshow', 'deck', 'pitch', 'keynote'],
  flyer: ['flyer', 'flyers', 'flier', 'leaflet', 'handout'], leaflet: ['leaflet'], poster: ['poster', 'posters'],
  brochure: ['brochure', 'brochures', 'booklet', 'bifold', 'trifold'], magazine: ['magazine', 'magazines'], lookbook: ['lookbook', 'lookbooks'],
  catalog: ['catalog', 'catalogue', 'catalogs'], profile: ['profile', 'profiles'], report: ['report', 'reports'], proposal: ['proposal', 'proposals'],
  portfolio: ['portfolio', 'portfolios'], resume: ['resume', 'cv'], certificate: ['certificate', 'diploma'], invitation: ['invitation', 'invite'],
  invoice: ['invoice'], letterhead: ['letterhead'], stationery: ['stationery'], newsletter: ['newsletter'], newspaper: ['newspaper'],
  planner: ['planner'], ebook: ['ebook'], infographic: ['infographic'],
  signature: ['signature'], wireframe: ['wireframe'], kit: ['kit'], moodboard: ['moodboard'], collage: ['collage'],
  tshirt: ['tshirt', 't-shirt'], apparel: ['apparel'],
}
const byId = (id: string) => KINDS.find(k => k.id === id)!
const bansFor = (k: Kind) => {
  const keep = new Set(k.own.flatMap(o => WORDS[o] ?? [o]))
  return Object.values(WORDS).flat().filter(w => !keep.has(w))
}

// Designers' typing: "Flayer", "Broucher", "Presentaion". Only long, distinctive words are matched loosely.
const LOOSE = ['flyer', 'brochure', 'presentation', 'magazine', 'catalogue', 'certificate', 'invitation', 'newsletter', 'letterhead', 'portfolio', 'proposal', 'infographic', 'social']
function distance(a: string, b: string) { // edits, two swapped letters counting as one
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
  }
  return d[a.length][b.length]
}
const plain = (s: string) => s.replace(/\.[a-z]{2,5}$/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z]+/g, ' ').trim()
  .split(' ').map(w => /^br(?:ou?|u)(?:s|c|ch|sh)[ueo]?[hr]*[ue]*re?s?$/.test(w) ? 'brochure' : w === 'instagram' || w === 'insta' || w === 'facebook' || w === 'fb' ? 'social media' : w.length < 5 ? w
    : LOOSE.find(l => l[0] === w[0] && w !== l && w !== l + 's' && distance(w, l) <= (l.length >= 8 && l !== 'invitation' ? 2 : 1)) ?? w).join(' ')

// The kind a name says. In "Magazine Launch Flyer" the last one is the design, the first is its subject.
function kindIn(name: string, screen: boolean): Kind | null {
  const text = plain(name)
  let best: Kind | null = null, at = -1
  for (const k of KINDS) for (const m of text.matchAll(k.re)) {
    // "story" and "post" alone are only social media on a screen size, or when the name says so.
    if (k.id === 'story' && !screen && !/social|media/.test(text)) continue
    if (k.id === 'post' && /^(?:posts?|feeds?)$/.test(m[0]) && !screen && !/social|media/.test(text)) continue
    const end = m.index + m[0].length
    if (end > at) { at = end; best = k }
  }
  return best
}

export function designFormat({ size = '', folder = '', file = '' }: FormatInput): DesignFormat {
  const m = size.match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*(px|mm|cm|in)?/i)
  const unit = m ? (m[3] ?? 'px').toLowerCase() : /\bA[3-6]\b/.test(size) ? 'mm' : ''
  const pages = Number(size.match(/(\d+)\s*(?:pages?|options?)\b/i)?.[1] ?? 0)
  const w = m ? Number(m[1]) : 0, h = m ? Number(m[2]) : 0, ratio = w && h ? h / w : 0
  const screen = unit === 'px' || !unit, px = unit === 'px' && w > 0
  const tall = px && ratio >= 1.45 && ratio <= 2.3
  // The folder is the designer's own name for it. The file may carry a title this tool gave it before.
  const parts = folder.split(/[/\\]/).filter(Boolean).reverse()
  let named: Kind | null = null
  for (const p of parts) if ((named = kindIn(p, screen))) break
  const fromFolder = !!named
  named ??= kindIn(file, screen)
  // Slides are never tall, and stories or posts are not A4: then the name can't be right.
  if (named?.id === 'presentation' && tall) named = null
  if (named && (named.id === 'story' || named.id === 'post') && unit && unit !== 'px') named = null

  const facts: string[] = []
  if (m || unit) facts.push(`Real size of the design, read from the file: ${size.trim()}${ratio ? ` (${ratio > 1.05 ? 'portrait, taller than wide' : ratio < 0.95 ? 'landscape, wider than tall' : 'square'})` : ''}.`)
  if (pages > 1) facts.push('The picture may show several pages side by side as an overview. That arrangement is NOT the format of the design: each page on its own has the size above.')
  if (named) {
    facts.push(`The designer says this is a ${named.label} template. This is certain: name the type "${named.label}" in template_type, in the title and in the first keywords, and never call it another kind of design.`)
    const banned = new Set(bansFor(named))
    // A word the designer put in the folder's name may be the subject ("Magazine Launch Flyer").
    if (fromFolder) for (const word of plain(folder).split(' ')) banned.delete(word)
    return { label: named.label, sure: true, facts, banned }
  }
  if (px && w <= 2400 && (ratio >= 1.7 && ratio <= 1.85 || ratio >= 1.45 && ratio < 1.7 && pages >= 3)) {
    facts.push('At this size it is most likely a social media story template. It is not a presentation, slide, brochure or magazine.')
    return { label: 'social media story', sure: false, facts, banned: new Set(bansFor(byId('story'))) }
  }
  // Sizes the team uses for these kinds (Batch482): 600 x 200 px email signatures, 1125 x 2436 px phone screens.
  if (px && h > 0 && w / h >= 2.5 && w <= 1200 && h <= 400) {
    facts.push('At this size it is most likely an email signature template. It is not a presentation, banner or brochure.')
    return { label: 'email signature', sure: false, facts, banned: new Set(bansFor(byId('signature'))) }
  }
  if (px && ratio >= 2.1 && ratio <= 2.3 && w >= 1000 && w <= 1300) {
    facts.push('This is the size of a phone screen, so it is most likely a mobile app screen or UI design. It is not a presentation, poster or story.')
    return { label: 'mobile app ui', sure: false, facts, banned: new Set(bansFor(byId('mobileui'))) }
  }
  const slides = new Set(WORDS.presentation)
  if (px && w <= 2400 && (Math.abs(ratio - 1) < 0.02 || Math.abs(ratio - 1.25) < 0.02)) {
    facts.push('This is a usual size for a social media post. It is not a presentation or slide.')
    return { label: 'social media post', sure: false, facts, banned: slides }
  }
  if (tall) { facts.push('A design this tall is not a presentation or slide.'); return { label: '', sure: false, facts, banned: slides } }
  return { label: '', sure: false, facts, banned: new Set() }
}

const bare = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
/** The title with words of the wrong kind of design taken out, and the right type put in when it is missing. */
export function fixTitle(title: string, f: DesignFormat): string {
  if (!f.label && !f.banned.size) return title
  const kept: string[] = []
  let cut = false // the word before was taken out: an "and" right after it goes too
  for (const w of title.split(/\s+/)) {
    if (w.split('-').some(p => f.banned.has(bare(p)))) { if (/^(?:and|&|or)$/i.test(kept[kept.length - 1] ?? '')) kept.pop(); cut = true; continue }
    if (cut && /^(?:and|&|or)$/i.test(w)) continue
    kept.push(w); cut = false
  }
  const changed = kept.length !== title.split(/\s+/).length
  let out = kept.join(' ')
  const words = f.label.split(' '), key = words[words.length - 1]
  const has = new RegExp(`\\b${key.replace(/y$/, '(?:y|ies)')}s?\\b`, 'i').test(out)
  if (f.label && !has && (f.sure || changed)) {
    const rest = out.split(' ').filter(w => !words.includes(bare(w))).join(' ')
    const type = f.label.replace(/\b[a-z]/g, c => c.toUpperCase())
    out = /\btemplates?\b/i.test(rest) ? rest.replace(/\btemplates?\b/i, t => `${type} ${t}`) : `${rest} ${type} Template`
  }
  return out.replace(/\b(for|with|of|and|in|&)\s+(?=(?:and|&|of|for|with|in)\b|$)/gi, '').replace(/\s{2,}/g, ' ').replace(/^(?:and|for|with|of|&)\s+/i, '').replace(/[\s,&-]+$/, '').trim() || title
}
/** Keywords for that type: the wrong kinds left out, the type's own words first when the type is certain. */
export function fixKeywords(list: string[], f: DesignFormat): string[] {
  const words = list.flatMap(k => k.split(/[\s_/|+]+/)).filter(w => w && !f.banned.has(bare(w)))
  return f.sure ? [...f.label.split(' ').filter(w => w !== 'up' && w !== 'page'), 'template', ...words] : words
}

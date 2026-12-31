// Adobe Stock title and keyword generation for the user's own design templates.
import { fixKeywords, fixTitle, type DesignFormat } from './design-format'
import { TEAM_EXAMPLES, type MetaExample } from './metadata-examples'

export type Mode = 'all' | 'title' | 'keywords'
export type Metadata = { templateType: string; title: string; keywords: string[]; category: number }

// Adobe Stock's 21 categories, by the number its CSV upload expects.
export const CATEGORIES = ['Animals', 'Buildings and Architecture', 'Business', 'Drinks', 'The Environment', 'States of Mind', 'Food', 'Graphic Resources', 'Hobbies and Leisure', 'Industry', 'Landscapes', 'Lifestyle', 'People', 'Plants and Flowers', 'Culture and Religion', 'Science', 'Social Issues', 'Sports', 'Technology', 'Transport', 'Travel']
export const categoryName = (n?: number) => n && n >= 1 && n <= 21 ? CATEGORIES[n - 1] : ''

export const SYSTEM = `You write Adobe Stock metadata for original graphic design TEMPLATES (not photos) made by the contributor.
Look carefully at the image and work out what it really is: the template type (for example social media post, social media story, business flyer, poster, brochure, business card, presentation slide, landing page, email signature, menu, resume, certificate, invitation, banner, infographic, packaging, t-shirt design, or another kind), its purpose, business niche or industry, main subject, visual elements, layout, colors, typography style, design style and intended use.
Rules that always apply:
- English only. Describe only what the design actually shows or clearly conveys. Never invent details.
- NEVER use a brand, company, product, app, platform or trademark name, in the title or in a keyword. This includes social networks and software (say "social media", "story", "post", "editable", not the app or program name). Never name design software or its file formats (Adobe, Photoshop, Illustrator, InDesign, Canva, Figma, PowerPoint, Word, Excel, PSD, AI, AIT, INDT and the like): use only words about the template itself, its type, subject, style, colors and use. The same goes for celebrity and copyrighted character names. Describe what the design is for in plain words instead.
- No promotional filler ("best", "amazing", "premium quality", "free"), no trending words unrelated to the design.
- Do not add "AI", "generative AI", "AI generated" or similar unless the instructions say the asset was made with generative AI; when they do, those two tags are added automatically, so do not repeat them.
- Answer with JSON only, no markdown, no commentary.`

const titleRules = `Title rules: one natural English title in Title Case (every word capitalised except short joining words such as a, the, for, with, of, and) that clearly names the template type and the main subject or niche, ideally under 70 characters (never over 200), no repeated words, no keyword stuffing, no trailing period.`
// The most keywords a design gets (owner's rule: never more than 40). Every list is cut to this, wherever it
// came from: the AI, an earlier result, the user's history, typing or a bulk edit.
export const MAX_KEYWORDS = 40
const keywordRules = `Keyword rules: up to 40 unique keywords (never more than 40) (aim for 35-40 when the design supports it). Adobe Stock only accepts SINGLE-WORD keywords: every keyword must be exactly one English word. Never a phrase (write "landing", "page" instead of "landing page"; "design", "template" instead of "design template") and never words glued together (no "designtemplate", "webdesign"). A normal hyphenated word like "e-commerce" counts as one word. The first 10 must be the most important: template type and primary subject first, then niche/industry and intended use. After that: design style, layout, visual elements, colors, typography, themes and audience. Lowercase, no filler words (and, the, for, with, of), no duplicates or near-duplicates (no simple plural/singular pairs), nothing that is not in or clearly conveyed by the design.`

// The team's own metadata for the most similar designs: the same kind first, then the most title words in common
// with what is known about this design (the designer's folder/file name and note). A style reference for the AI.
export function closestExamples(format: DesignFormat | undefined, text: string, n = 2): MetaExample[] {
  const words = new Set(text.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 3 && w !== 'template'))
  const score = (e: MetaExample) => (format?.label && e.kind === format.label ? 10 : 0) + e.title.toLowerCase().split(/[^a-z]+/).filter(w => words.has(w)).length
  // When the kind is known, only examples of that kind: another kind's words would pull the AI the wrong way.
  const pool = format?.label && TEAM_EXAMPLES.some(e => e.kind === format.label) ? TEAM_EXAMPLES.filter(e => e.kind === format.label) : TEAM_EXAMPLES
  return pool.map(e => ({ e, s: score(e) })).filter(x => x.s > 0).sort((a, z) => z.s - a.s).slice(0, n).map(x => x.e)
}

export function buildPrompt(mode: Mode, opts: { hint?: string; aiMade?: boolean; currentTitle?: string; currentKeywords?: string[]; avoid?: string[]; format?: DesignFormat; name?: string }) {
  const f = opts.format
  const examples = closestExamples(f, [opts.name, opts.hint].filter(Boolean).join(' '))
  if (f) opts = { ...opts, currentKeywords: opts.currentKeywords?.filter(k => !f.banned.has(k.toLowerCase())) }
  const context = [
    ...(f?.facts ?? []),
    f?.banned.size ? `Wrong for this design, never use in the title or keywords: ${[...f.banned].join(', ')}.` : '',
    opts.hint ? `Contributor note about this design (use only if it matches the image): ${opts.hint.slice(0, 300)}` : '',
    opts.avoid?.length ? `Never use these words in the title or keywords: ${opts.avoid.slice(0, 60).join(', ')}.` : '',
    examples.length ? `How the contributor's team writes metadata for similar designs (style reference only: follow the title pattern, the order of the keywords and their kind of words, but describe THIS design and never copy a word that does not fit it):\n${examples.map(e => `- Title: ${e.title}\n  Keywords: ${e.keywords.slice(0, 25).join(', ')}`).join('\n')}` : '',
    opts.aiMade ? 'This asset was made with generative AI tools. The tags "ai" and "generative ai" are added automatically, so leave them out of your list.' : 'The asset was not made with generative AI. Do not use any AI-related keywords.',
  ].filter(Boolean).join('\n')
  if (mode === 'title') return `${context}\n${titleRules}\nThe current keywords are: ${(opts.currentKeywords ?? []).join(', ')}.\nWrite a fresh, better title that differs from "${opts.currentTitle ?? ''}".\nReturn {"template_type": string, "title": string}.`
  if (mode === 'keywords') return `${context}\n${keywordRules}\nThe title is: "${opts.currentTitle ?? ''}". Write a fresh keyword list for this design.\nReturn {"template_type": string, "keywords": string[]}.`
  const categories = CATEGORIES.map((c, i) => `${i + 1} ${c}`).join(', ')
  return `${context}\n${titleRules}\n${keywordRules}\nCategory: pick the one Adobe Stock category number that fits best (${categories}). Design templates are usually 8 Graphic Resources unless the subject clearly belongs elsewhere.\nReturn {"template_type": string, "title": string, "keywords": string[], "category": number}.`
}

const AI_WORDS = /^(ai|a\.i\.|ai generated|ai-generated|generative|generative ai|ai art|ai image|artificial intelligence|midjourney|dall-e|stable diffusion)$/i
// Adobe Stock asks for these two exact tags on assets made with generative AI tools.
export const AI_TAGS = ['ai', 'generative ai']

// Brand, company, product and platform names are trademarks, so they are never allowed in a title or a
// keyword. Matching is on whole words, so ordinary words inside a name (for example "apple" the fruit,
// "visa" the document) are only removed when they really are the name.
const BRANDS = [
  'adobe', 'photoshop', 'illustrator', 'indesign', 'lightroom', 'acrobat', 'coreldraw', 'corel', 'canva', 'figma', 'sketch app', 'affinity', 'procreate', 'inkscape', 'microsoft', 'powerpoint', 'microsoft word', 'microsoft excel', 'office 365', 'google', 'gmail', 'android', 'apple inc', 'apple iphone', 'iphone', 'ipad', 'macbook', 'ios', 'instagram', 'facebook', 'whatsapp', 'twitter', 'tiktok', 'youtube', 'linkedin', 'pinterest', 'snapchat', 'snapshot chat', 'threads app', 'telegram', 'discord', 'reddit', 'tumblr', 'twitch', 'netflix', 'spotify', 'amazon', 'ebay', 'etsy', 'shopify', 'alibaba', 'aliexpress', 'walmart', 'ikea', 'target store', 'costco',
  'nike', 'adidas', 'reebok', 'gucci', 'prada', 'chanel', 'versace', 'zara', 'h&m', 'uniqlo', 'levis', "levi's", 'rolex', 'cartier',
  'coca cola', 'coca-cola', 'pepsi', 'fanta', 'nestle', 'starbucks', 'mcdonalds', "mcdonald's", 'burger king', 'kfc', 'subway restaurant', 'dominos', "domino's", 'pizza hut', 'dunkin', 'red bull', 'heineken',
  'toyota', 'honda', 'bmw', 'mercedes', 'audi', 'ferrari', 'lamborghini', 'tesla', 'ford motor', 'hyundai', 'kia motors', 'suzuki', 'yamaha',
  'samsung', 'sony', 'lg electronics', 'oneplus', 'huawei', 'xiaomi', 'oppo', 'vivo phone', 'nokia', 'intel', 'nvidia', 'dell computer', 'lenovo', 'asus', 'acer', 'canon camera', 'nikon', 'gopro', 'fujifilm',
  'visa card', 'mastercard', 'paypal', 'stripe payments', 'bkash', 'nagad', 'rocket payment', 'western union', 'mastercard', 'american express',
  'disney', 'pixar', 'marvel', 'dc comics', 'star wars', 'pokemon', 'nintendo', 'playstation', 'xbox', 'minecraft', 'fortnite', 'barbie', 'lego', 'hello kitty', 'mickey mouse', 'batman', 'superman', 'spiderman', 'spider-man', 'harry potter',
  'chatgpt', 'openai', 'claude ai', 'anthropic', 'gemini ai', 'copilot', 'midjourney', 'dall-e', 'dalle', 'stable diffusion', 'firefly adobe', 'shutterstock', 'freepik', 'envato', 'getty images', 'istock', 'vecteezy', 'dribbble', 'behance', 'wordpress', 'wix', 'squarespace', 'uber', 'airbnb', 'zoom meeting', 'slack', 'notion app', 'dropbox', 'paypal',
]
// Design software and its file formats (owner's rule, and Adobe's: no product names in titles or keywords). SOFTWARE
// is found inside a word too ("photoshoptemplate"), FORMATS only as a whole word. Ordinary design words that are also
// a program's name (sketch, word, publisher, illustration, canvas) stay.
const SOFTWARE = /photo-?shop|illustrators?\b|in-?design(?!e)|adobe|light-?room|after-?effects|premiere-?pro|dreamweaver|corel-?draw|\bcorel\b|\bcanva\b|canva-?(?:template|pro|design)|figma|power-?point|procreate|inkscape|\bgimp\b|quark-?xpress|scribus|microsoft|ms-?(?:word|office|excel)\b|\bexcel\b|google-?(?:docs?|slides?|sheets?)|libre-?office|open-?office|cap-?cut|cinema-?4d|autocad|sketch-?up|affinity-?(?:designer|photo|publisher)|vista-?create|\bcrello\b|adobe-?express|photopea|pixlr|elementor|webflow|\bframer\b|filmora|davinci-?resolve|midjourney|chat-?gpt|\bkeynote\b/i
const FORMATS = /^(?:psdt?|psb|ait|indt|indd|idml|pptx?|docx?|xlsx?|cdr|afdesign|afphoto|afpub)$/i
const softwareIn = (word: string) => SOFTWARE.test(word) || FORMATS.test(word)
const brandPatterns = BRANDS.map(b => new RegExp(`(^|[^\\p{L}\\p{N}])${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[\s-]+/g, '[\\s-]+')}($|[^\\p{L}\\p{N}])`, 'iu'))
export const findBrand = (text: string): string | null => BRANDS.find((_, i) => brandPatterns[i].test(text)) ?? text.match(SOFTWARE)?.[0].toLowerCase() ?? text.split(/[^\p{L}\p{N}]+/u).find(w => FORMATS.test(w))?.toLowerCase() ?? null
// Takes brand names out of a title and tidies up the spacing left behind.
export function stripBrands(title: string) {
  let out = title
  brandPatterns.forEach((re, i) => { for (let n = 0; n < 4 && re.test(out); n++) out = out.replace(re, (m, a: string, b: string) => `${a}${b}`) })
  // Program names of more than one word first ("after effects"), then any word that holds one or is a file format.
  out = out.replace(/\b(?:after effects|google (?:docs|slides|sheets)|ms (?:word|office|excel)|premiere pro|cinema 4d|affinity (?:designer|photo|publisher)|power point|corel draw)\b/gi, ' ')
    .split(/\s+/).filter(w => !softwareIn(w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))).join(' ')
  // What is left hanging: "Flyer Template for", "and Flyer", "()" .
  if (out !== title) out = out.replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/(?:[\s,&+|/-]+|\b(?:for|in|with|and|or|by|on|using|made|editable in)\s*)+$/i, '').replace(/^(?:[\s,&+|/-]+|(?:and|or|for|with|in)\s+)+/i, '').replace(/\b(for|in|with|by)\s+(?:and|or|&)\s+/gi, '$1 ')
  return out.replace(/\s{2,}/g, ' ').replace(/\s+([,.])/g, '$1').replace(/^[\s,.-]+|[\s,.-]+$/g, '').trim()
}
// Title Case for the title: every word starts with a capital, except short joining words, which stay
// lowercase unless they are first or last. Words already written in capitals (PSD, CMYK, 3D) are left alone.
const SMALL = new Set(['a', 'an', 'the', 'and', 'or', 'nor', 'but', 'for', 'with', 'of', 'in', 'on', 'at', 'to', 'by', 'from', 'as', 'vs', 'via', 'per'])
// Words that stay in capitals in a design title.
const CAPS = new Set(['psd', 'ai', 'eps', 'pdf', 'jpg', 'jpeg', 'png', 'svg', 'tiff', 'cmyk', 'rgb', 'dpi', 'ppi', 'ui', 'ux', 'cv', 'hd', '3d', '2d', 'a3', 'a4', 'a5', 'us', 'uk', 'diy', 'qr', 'b2b', 'b2c', 'faq', 'id', 'tv', 'pos'])
const capitalize = (w: string) => w.split('-').map(part => part && /[a-z]/.test(part[0]) ? part[0].toUpperCase() + part.slice(1) : part).join('-')
export function titleCase(title: string) {
  // A title written all in capitals is lowercased first, so it can be cased properly.
  const letters = title.replace(/[^\p{L}]/gu, '')
  const words = (letters && letters === letters.toUpperCase() ? title.toLowerCase() : title).split(' ')
  return words.map((w, i) => {
    if (!w) return w
    const bare = w.replace(/[^\p{L}\p{N}-]/gu, '')
    const low = bare.toLowerCase()
    if (CAPS.has(low)) return w.replace(bare, bare.toUpperCase())
    if (bare.length > 1 && bare.length <= 5 && bare === bare.toUpperCase() && /\p{L}/u.test(bare)) return w // an acronym the AI wrote
    if (i > 0 && i < words.length - 1 && SMALL.has(low)) return w.toLowerCase()
    return capitalize(/[A-Z].*[A-Z]/.test(bare) ? w : w.toLowerCase())
  }).join(' ')
}

// Cleans the model's answer: valid JSON, unique keywords, at most 40, no AI words unless allowed.
export function parseAnswer(text: string, aiMade: boolean, aiLast = false, format?: DesignFormat): Partial<Metadata> {
  const start = text.indexOf('{'), end = text.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('The AI answer was not in the expected format.')
  const raw = JSON.parse(text.slice(start, end + 1)) as { template_type?: unknown; title?: unknown; keywords?: unknown; category?: unknown }
  const out: Partial<Metadata> = {}
  if (typeof raw.template_type === 'string') out.templateType = raw.template_type.trim().slice(0, 60)
  if (typeof raw.title === 'string') out.title = titleCase(stripBrands(raw.title.replace(/\s+/g, ' ').replace(/[.]+$/, '').trim())).slice(0, 200)
  if (format && out.title) out.title = titleCase(fixTitle(out.title, format)).slice(0, 200)
  if (format?.sure) out.templateType = `${format.label} template`
  if (Array.isArray(raw.keywords)) out.keywords = cleanKeywords(format ? fixKeywords(raw.keywords.filter((k): k is string => typeof k === 'string' && !findBrand(k)), format) : raw.keywords.filter((k): k is string => typeof k === 'string'), aiMade, MAX_KEYWORDS, aiLast)
  const cat = Number(raw.category)
  if (Number.isInteger(cat) && cat >= 1 && cat <= 21) out.category = cat
  return out
}

// Adobe Stock keywords must be single words: phrases are split into their words ("landing page" becomes
// "landing", "page"), filler words are dropped, and duplicates or plural/singular pairs are removed.
const STOP = new Set(['a', 'an', 'and', 'or', 'the', 'of', 'for', 'with', 'to', 'in', 'on', 'at', 'by', 'from', 'as', 'is', 'are', 'your', 'our', 'its', 'this', 'that', '&'])
// The spellings that count as the same keyword: case, hyphens ("e-commerce" = "ecommerce") and simple plurals
// ("flyers" = "flyer", "boxes" = "box", "categories" = "category").
const kwForms = (k: string) => { const b = k.toLowerCase().replace(/-/g, ''); return [b, b.replace(/s$/, ''), b.replace(/es$/, ''), b.replace(/ies$/, 'y')] }
// Last line of defence before anything is shown, saved or written into a file: every keyword exactly once.
export function uniqueKeywords(list: string[]) {
  const seen = new Set<string>()
  return list.filter(k => { const t = k.trim(); if (!t || findBrand(t)) return false; const forms = t.includes(' ') ? [t.toLowerCase()] : kwForms(t); if (forms.some(f => seen.has(f))) return false; forms.forEach(f => seen.add(f)); return true })
}
// With aiLast the two AI tags go at the end instead of taking the first, most valuable places.
export function cleanKeywords(input: string[], aiMade: boolean, max = MAX_KEYWORDS, aiLast = false) {
  const seen = new Set<string>()
  const list: string[] = []
  // On an AI-made asset the two required tags are kept as whole tags and are never split up.
  if (aiMade) AI_TAGS.forEach(tag => { tag.split(' ').forEach(w => seen.add(w)); seen.add(tag) })
  if (aiMade && !aiLast) list.push(...AI_TAGS)
  const room = aiMade && aiLast ? max - AI_TAGS.length : max
  const done = () => aiMade && aiLast ? [...list, ...AI_TAGS] : list
  for (const item of input) {
    if (findBrand(item)) continue // a brand name, even inside a phrase: drop the whole thing
    for (const raw of item.toLowerCase().split(/[\s_/|+]+/)) {
      const k = raw.replace(/[^\p{L}\p{N}-]/gu, '').replace(/^-+|-+$/g, '').slice(0, 40)
      if (!k || k.length < 2 && !/\d/.test(k) || STOP.has(k)) continue
      if (AI_WORDS.test(k) || k === 'generated') continue // the two allowed AI tags are added above
      if (findBrand(k)) continue
      const forms = kwForms(k)
      if (forms.some(f => seen.has(f))) continue
      forms.forEach(f => seen.add(f))
      list.push(k)
      if (list.length === room) return done()
    }
  }
  return done()
}

// Adds typed or pasted keywords to a list. New words always get in: when the list is full, the last
// (least important) keywords make room. The two AI tags stay where they were (first or last). Words that
// can't be added are returned with the reason, so the page can say why instead of ignoring them.
export function addKeywords(current: string[], text: string | string[], max = MAX_KEYWORDS) {
  const hasAi = current.includes(AI_TAGS[1])
  const aiLast = hasAi && current.indexOf(AI_TAGS[1]) > current.length - 3 && current.length > 2
  const base = uniqueKeywords(current.filter(k => !AI_TAGS.includes(k)))
  const typed = (Array.isArray(text) ? text : text.split(/[,\n;]+/)).map(w => w.trim()).filter(Boolean)
  const skipped: { word: string; reason: string }[] = []
  const seen = new Set(base.flatMap(k => kwForms(k)))
  const fresh: string[] = []
  for (const item of typed) {
    if (findBrand(item)) { skipped.push({ word: item, reason: 'brand name' }); continue }
    const words = cleanKeywords([item], false, 99)
    if (!words.length) { skipped.push({ word: item, reason: AI_WORDS.test(item.trim()) ? 'AI tag' : 'too short or a filler word' }); continue }
    for (const w of words) {
      if (kwForms(w).some(f => seen.has(f))) { skipped.push({ word: w, reason: 'already in the list' }); continue }
      kwForms(w).forEach(f => seen.add(f)); fresh.push(w)
    }
  }
  const room = max - (hasAi ? AI_TAGS.length : 0)
  const kept = fresh.slice(0, room)
  const dropped = base.length + kept.length > room ? base.slice(room - kept.length) : []
  const merged = [...base.slice(0, room - kept.length), ...kept]
  const keywords = hasAi ? (aiLast ? [...merged, ...AI_TAGS] : [...AI_TAGS, ...merged]) : merged
  return { keywords, added: kept, dropped, skipped }
}

// A saved or restored list made to follow today's rules (single words, each once, at most 40), with the
// two AI tags kept first or last as they were.
export function tidyKeywords(list: unknown): string[] {
  const raw = (Array.isArray(list) ? list : []).map(String).map(k => k.trim()).filter(Boolean)
  const ai = raw.includes(AI_TAGS[1])
  return cleanKeywords(raw, ai, MAX_KEYWORDS, ai && raw.indexOf(AI_TAGS[1]) > 1)
}

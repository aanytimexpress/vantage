import { LOREM_WORDS } from './rules'
import type { Brand } from './brands'

// Words of a text with their position in it. Letters only (apostrophes and hyphens inside a word are kept).
export type Token = { word: string; start: number; end: number }
export function tokens(text: string): Token[] {
  const out: Token[] = []
  const re = /[\p{L}][\p{L}'’-]*[\p{L}]|[\p{L}]/gu
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) out.push({ word: m[0].replace(/[’]/g, "'").replace(/^'+|'+$/g, ''), start: m.index, end: m.index + m[0].length })
  return out
}

type Speller = { correct(word: string): boolean; suggest(word: string): string[] }
let speller: Promise<Speller | null> | null = null
// English Hunspell dictionaries (US and UK, so "color" and "colour" both pass), loaded once in the browser from the
// dictionary-en and dictionary-en-gb packages on jsDelivr.
const get = (url: string) => fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.text() })
export function loadSpeller(): Promise<Speller | null> {
  speller ??= (async () => {
    try {
      const [{ default: nspell }, usAff, usDic, gbAff, gbDic] = await Promise.all([
        import('nspell'),
        get('https://cdn.jsdelivr.net/npm/dictionary-en@4.0.0/index.aff'), get('https://cdn.jsdelivr.net/npm/dictionary-en@4.0.0/index.dic'),
        get('https://cdn.jsdelivr.net/npm/dictionary-en-gb@3.0.0/index.aff').catch(() => ''), get('https://cdn.jsdelivr.net/npm/dictionary-en-gb@3.0.0/index.dic').catch(() => ''),
      ])
      const us = nspell({ aff: usAff, dic: usDic }) as Speller
      const gb = gbAff && gbDic ? nspell({ aff: gbAff, dic: gbDic }) as Speller : null
      return { correct: (w: string) => us.correct(w) || !!gb?.correct(w), suggest: (w: string) => us.suggest(w) }
    } catch { speller = null; return null }
  })()
  return speller
}

// Words not worth checking: lorem ipsum, very short words, words with digits, words in all capitals up to 5 letters
// (abbreviations), web addresses and emails are cut out before this.
export function skipWord(word: string, allowed: Set<string>) {
  const w = word.toLowerCase().replace(/'s$/, '')
  if (w.length < 3) return true
  if (LOREM_WORDS.has(w)) return true
  if (allowed.has(w)) return true
  if (/^[A-Z]{2,5}$/.test(word)) return true
  return false
}

export function misspelled(text: string, s: Speller, allowed: Set<string>): { word: string; start: number; end: number; suggest: string[] }[] {
  const clean = text.replace(/\b(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+/gi, m => ' '.repeat(m.length))
  const out: { word: string; start: number; end: number; suggest: string[] }[] = []
  for (const t of tokens(clean)) {
    if (skipWord(t.word, allowed)) continue
    const parts = t.word.split('-').filter(Boolean)
    if (parts.every(p => p.length < 3 || s.correct(p) || s.correct(p.toLowerCase()) || LOREM_WORDS.has(p.toLowerCase()) || allowed.has(p.toLowerCase()))) continue
    out.push({ ...t, suggest: s.suggest(t.word).slice(0, 3) })
  }
  return out
}

// Brand names as whole words, from the IP brand list (brands.ts). One combined pattern per kind, longest names first,
// so "Google Play" wins over "Google". Names that are also everyday words ("Apple", "Shell") and short all-capital
// names ("UPS", "GTA") only count when written with the brand's own capitals. Spaces, hyphens and apostrophes may
// differ ("Coca Cola", "CocaCola", "McDonalds").
export type BrandHit = { brand: string; category: string; common: boolean; start: number; end: number }
export type BrandMatcher = { find(text: string): BrandHit[]; size: number }

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}&+]/gu, '')
const termPattern = (t: string) => t.split('').map(ch => {
  if (/\s|-/.test(ch)) return '[\\s\\-]*'
  if (ch === "'" || ch === '\u2019') return "['\u2019]?"
  if (ch === '.') return '\\.?\\s*'
  return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}).join('')

export function makeBrandMatcher(list: Brand[]): BrandMatcher {
  const byKey = new Map<string, Brand>()
  const loose: string[] = [], exact: string[] = [], seen = new Set<string>()
  for (const b of list) {
    if (b.image) continue
    for (const t of [b.name, ...b.aliases]) {
      const k = norm(t)
      if (!k || seen.has(t.toLowerCase())) continue
      seen.add(t.toLowerCase())
      if (!byKey.has(k)) byKey.set(k, b)
      const acronym = /^[A-Z0-9&+]{2,4}$/.test(t.replace(/[\s-]/g, ''))
      ;(b.common || acronym ? exact : loose).push(t)
    }
  }
  const build = (terms: string[], flags: string) => terms.length
    ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...terms].sort((a, b) => b.length - a.length).map(termPattern).join('|')})(?![\\p{L}\\p{N}])`, flags) : null
  const reLoose = build(loose, 'giu'), reExact = build(exact, 'gu')
  const run = (re: RegExp | null, text: string) => {
    const out: BrandHit[] = []
    if (!re) return out
    re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) {
      const b = byKey.get(norm(m[0]))
      if (b) out.push({ brand: b.name, category: b.category, common: b.common, start: m.index, end: m.index + m[0].length })
      if (m[0].length === 0) re.lastIndex++
    }
    return out
  }
  return {
    size: list.length,
    find(text: string) {
      const a = run(reLoose, text)
      const b = run(reExact, text).filter(h => !a.some(x => h.start < x.end && x.start < h.end))
      return [...a, ...b].sort((x, y) => x.start - y.start)
    },
  }
}
export const brandHits = (text: string, m: BrandMatcher) => m.find(text)

// Trademark signs in template text.
export function tmHits(text: string): { sign: string; start: number; end: number }[] {
  const out: { sign: string; start: number; end: number }[] = []
  const re = /[\u2122\u00ae\u2120]|\((?:tm|TM|r|R)\)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) out.push({ sign: m[0], start: m.index, end: m.index + m[0].length })
  return out
}

// Real years in dates (Adobe asks for 20XX so templates stay current).
export function yearHits(text: string): { year: string; start: number; end: number }[] {
  const out: { year: string; start: number; end: number }[] = []
  const re = /(?<![\d.,])(19[5-9]\d|20[0-4]\d)(?![\d.,]?\d)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) out.push({ year: m[0], start: m.index, end: m.index + m[0].length })
  return out
}

import { LOREM_WORDS } from './rules'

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

// Brand names as whole words, case ignored ("iPhone", "iphone", "Facebook's").
export function brandHits(text: string, brands: string[]): { brand: string; start: number; end: number }[] {
  const out: { brand: string; start: number; end: number }[] = []
  for (const b of brands) {
    const name = b.trim()
    if (!name) continue
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, 'giu')
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) out.push({ brand: name, start: m.index, end: m.index + m[0].length })
  }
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

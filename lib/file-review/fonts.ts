import { ADOBE_SEED, ALLOWED_SYSTEM, SYSTEM_FONTS } from './rules'

// Font names come in different shapes: "Myriad Pro" (family), "MyriadPro-BoldIt" (PostScript name, from Photoshop),
// "Acumin Variable Concept". Everything is compared as a key: lowercase letters and digits only.
export const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
// PostScript names: the part before the dash is the family ("TimesNewRomanPS-BoldMT" -> "timesnewromanps").
const STYLE_WORDS = /\b(regular|normal|book|roman|medium|bold|semibold|demibold|extrabold|ultrabold|black|heavy|light|extralight|ultralight|thin|hairline|italic|oblique|condensed|narrow|it)\b/gi
export function familyKey(name: string) {
  if (!name.includes(' ')) return key(name.split('-')[0].replace(/(PSMT|PS|MT)$/, '')) || key(name)
  return key(name.replace(STYLE_WORDS, ' ')) || key(name)
}

// A readable family name from a PostScript name: "AcuminVariableConcept" -> "Acumin Variable Concept".
export function displayFamily(name: string) {
  if (name.includes(' ')) return name.trim()
  const base = name.split('-')[0].replace(/(PSMT|PS|MT)$/, '')
  return base.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').trim()
}

const starts = (k: string, list: string[]) => list.some(f => { const fk = key(f); return k === fk || k.startsWith(fk) })
// Variable fonts: Adobe Fonts names them "… Variable" (for example "Acumin Variable Concept"); some use "VF".
export const isVariable = (name: string, type = '') => /variable/i.test(name) || /\bVF\b|[a-z]VF$|-VF\b/.test(name) || /variable/i.test(type)

export type FontStatus = 'arial' | 'system' | 'variable' | 'adobe' | 'not-adobe' | 'unknown'
export type FontLists = { adobe: string[]; notAdobe: string[] } // keys, from the super admin's choices and fonts.adobe.com lookups

export function classify(name: string, lists: FontLists, type = ''): FontStatus {
  const k = key(name), fk = familyKey(name)
  if (starts(k, ALLOWED_SYSTEM) || starts(fk, ALLOWED_SYSTEM)) return 'arial'
  const adobeKnown = lists.adobe.some(a => k.startsWith(a) || fk.startsWith(a)) || starts(k, ADOBE_SEED)
  if (isVariable(name, type)) return 'variable'
  if (adobeKnown) return 'adobe'
  if (lists.notAdobe.some(a => k.startsWith(a) || fk.startsWith(a))) return 'not-adobe'
  // System fonts are matched on the whole family, so "Futura PT" (on Adobe Fonts) is not taken for "Futura".
  if (SYSTEM_FONTS.some(f => { const s = key(f); return k === s || fk === s })) return 'system'
  return 'unknown'
}

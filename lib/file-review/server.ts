import { sql } from '../db'
import type { User } from '../users'
import { DEFAULT_BRANDS } from './rules'
import { brandList } from './brands'
import { key } from './fonts'
import { getProfileExtras } from '../extras'

// Settings of the File review section, kept in app_settings as JSON:
// - usable: false while only the super admin may run checks; true lets every signed-in account use it.
//   Everyone can always open the page and see what it checks (view only).
// - brands: brand names the super admin added to the built-in IP list (brands.ts), as "Name" or "Name, category".
//   brandsOff: built-in names the super admin turned off. words: words the spelling check accepts.
// - adobe / notAdobe: font family keys decided by the super admin (override the fonts.adobe.com lookup).
// - members: team members (their name in the Team hours list) who may run checks even while it is closed to others.
export type ReviewSettings = { usable: boolean; brands: string[]; brandsOff: string[]; words: string[]; adobe: string[]; notAdobe: string[]; members: string[] }
// Sumon Rahman may use it until the super admin changes the list.
export const DEFAULT_MEMBERS = ['Sumon Rahman']
export const DEFAULT_REVIEW: ReviewSettings = { usable: false, brands: [], brandsOff: [], words: [], adobe: [], notAdobe: [], members: DEFAULT_MEMBERS }
// Earlier versions kept the whole brand list in the settings: names that are built in now are not "added".
const builtIn = () => new Set([...brandList().flatMap(b => [b.name, ...b.aliases]), ...DEFAULT_BRANDS].map(n => n.toLowerCase()))
const extras = (v: string[]) => { const b = builtIn(); return v.filter(n => !b.has(n.split(',')[0].trim().replace(/^\*/, '').toLowerCase())) }

let ready: Promise<unknown> | null = null
async function ensure() {
  ready ??= (async () => {
    await sql()`CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`
    // Fonts looked up on fonts.adobe.com: found or not, so each family is looked up once.
    await sql()`CREATE TABLE IF NOT EXISTS file_review_fonts (font_key text PRIMARY KEY, name text NOT NULL, adobe boolean NOT NULL, slug text, checked_at timestamptz NOT NULL DEFAULT now())`
    // A small fingerprint (64-bit picture hash) of each reviewed thumbnail, to spot templates that look the same.
    await sql()`CREATE TABLE IF NOT EXISTS file_review_hashes (name text PRIMARY KEY, hash text NOT NULL, user_id int, created_at timestamptz NOT NULL DEFAULT now())`
  })().catch(error => { ready = null; throw error })
  await ready
}

const clean = (v: unknown, max: number) => Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string').map(x => x.trim()).filter(Boolean).map(x => x.slice(0, 80)))].slice(0, max) : []

export async function getReviewSettings(): Promise<ReviewSettings> {
  try {
    await ensure()
    const rows = await sql()`SELECT value FROM app_settings WHERE key = 'file_review'`
    const saved = rows[0] ? JSON.parse(rows[0].value as string) as Partial<ReviewSettings> : {}
    return {
      usable: saved.usable === true,
      brands: extras(clean(saved.brands, 2000)), brandsOff: clean(saved.brandsOff, 2000),
      words: clean(saved.words, 5000), adobe: clean(saved.adobe, 5000), notAdobe: clean(saved.notAdobe, 5000),
      members: Array.isArray(saved.members) ? clean(saved.members, 200) : DEFAULT_MEMBERS,
    }
  } catch { return DEFAULT_REVIEW }
}

export async function saveReviewSettings(change: Partial<ReviewSettings>) {
  await ensure()
  const now = await getReviewSettings()
  const next: ReviewSettings = {
    usable: typeof change.usable === 'boolean' ? change.usable : now.usable,
    brands: change.brands ? extras(clean(change.brands, 2000)) : now.brands,
    brandsOff: change.brandsOff ? clean(change.brandsOff, 2000) : now.brandsOff,
    words: change.words ? clean(change.words, 5000).map(w => w.toLowerCase()) : now.words,
    adobe: change.adobe ? clean(change.adobe, 5000).map(key) : now.adobe,
    notAdobe: change.notAdobe ? clean(change.notAdobe, 5000).map(key) : now.notAdobe,
    members: change.members ? clean(change.members, 200) : now.members,
  }
  await sql()`INSERT INTO app_settings (key, value) VALUES ('file_review', ${JSON.stringify(next)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`
  return next
}

// Who may run checks: the super admin, every signed-in account when it is open to all, and the team members
// on the list (matched by the team member their account is linked to). Everyone may open the page.
export async function canUse(user: User | null, s: ReviewSettings) {
  if (!user) return false
  if (user.role === 'super_admin' || s.usable) return true
  if (!s.members.length) return false
  const { memberName } = await getProfileExtras(user.id).catch(() => ({ memberName: null }))
  const want = new Set(s.members.map(m => m.toLowerCase()))
  return !!memberName && want.has(memberName.toLowerCase())
}

// ---------- Adobe Fonts lookup ----------
// fonts.adobe.com has a page per family at /fonts/<slug> titled "<Family> | Adobe Fonts". A family name is turned
// into a few likely slugs ("Acumin Pro Condensed" -> acumin-pro-condensed, acumin-pro, acumin) and the first page that
// exists and carries the same family name in its title counts. One small request per new family, remembered.
const WEIGHTS = /\b(thin|hairline|extra ?light|ultra ?light|light|book|regular|normal|roman|medium|semi ?bold|demi ?bold|bold|extra ?bold|ultra ?bold|heavy|black|italic|oblique|condensed|compressed|narrow|extended|expanded|wide|display|text|caption|subhead|it|cn|cond|ext)\b/gi
function slugs(family: string): string[] {
  const words = family.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean)
  const out = new Set<string>()
  const add = (w: string[]) => { if (w.length) out.add(w.join('-')) }
  add(words)
  const noWeight = family.replace(WEIGHTS, ' ').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean)
  add(noWeight)
  const noPro = noWeight.filter(w => !['pro', 'std', 'lt', 'mt', 'ps', 'variable', 'vf', 'concept', 'nova', 'pe', 'cf'].includes(w) || w === noWeight[0])
  add(noPro)
  if (noWeight.length > 1) add(noWeight.slice(0, -1))
  if (noWeight.length > 2) add(noWeight.slice(0, 2))
  return [...out].slice(0, 5)
}

async function adobePage(slug: string): Promise<string | null> {
  try {
    const res = await fetch(`https://fonts.adobe.com/fonts/${encodeURIComponent(slug)}`, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; file-review)' }, signal: AbortSignal.timeout(8000), redirect: 'follow' })
    if (!res.ok) return null
    const html = (await res.text()).slice(0, 200_000)
    return html.match(/<title>\s*([^<|]+?)\s*\|\s*Adobe Fonts\s*<\/title>/i)?.[1]?.trim() ?? null
  } catch { return null }
}

export type FontAnswer = { name: string; key: string; adobe: boolean | null; slug: string | null }
export async function lookupFonts(families: string[]): Promise<FontAnswer[]> {
  await ensure()
  const wanted = [...new Map(families.map(f => [key(f), f.trim().slice(0, 120)])).entries()].filter(([k]) => k).slice(0, 40)
  if (!wanted.length) return []
  const keys = wanted.map(([k]) => k)
  const rows = await sql()`SELECT font_key, adobe, slug, checked_at FROM file_review_fonts WHERE font_key = ANY(${keys})`
  const known = new Map(rows.map(r => [r.font_key as string, r]))
  const out: FontAnswer[] = []
  for (const [k, name] of wanted) {
    const row = known.get(k)
    // A "not found" answer is tried again after a week (pages and names change).
    if (row && (row.adobe || Date.now() - new Date(row.checked_at as string).getTime() < 7 * 864e5)) { out.push({ name, key: k, adobe: row.adobe as boolean, slug: (row.slug as string) ?? null }); continue }
    let found: string | null = null
    let reachable = false
    for (const s of slugs(name)) {
      const title = await adobePage(s)
      if (title !== null) reachable = true
      if (title) {
        const t = key(title)
        // The font's own name must start with the Adobe family name ("FuturaPT-Book" on "Futura PT"), so a system
        // "Futura" is not taken for Adobe's "Futura PT".
        if (t && k.startsWith(t)) { found = s; break }
      }
    }
    // When fonts.adobe.com did not answer at all, nothing is saved (the font shows as not confirmed).
    if (!found && !reachable) { out.push({ name, key: k, adobe: null, slug: null }); continue }
    await sql()`INSERT INTO file_review_fonts (font_key, name, adobe, slug) VALUES (${k}, ${name}, ${!!found}, ${found})
      ON CONFLICT (font_key) DO UPDATE SET name = EXCLUDED.name, adobe = EXCLUDED.adobe, slug = EXCLUDED.slug, checked_at = now()`
    out.push({ name, key: k, adobe: !!found, slug: found })
  }
  return out
}

// ---------- Thumbnail fingerprints ----------
export async function listHashes(): Promise<{ key: string; hash: string }[]> {
  await ensure()
  const rows = await sql()`SELECT name, hash FROM file_review_hashes ORDER BY created_at DESC LIMIT 20000`
  return rows.map(r => ({ key: r.name as string, hash: r.hash as string }))
}
export async function saveHashes(items: { key: string; hash: string }[], userId: number) {
  await ensure()
  for (const it of items.slice(0, 500)) {
    if (!/^[0-9a-f]{16}$/.test(it.hash) || !it.key) continue
    await sql()`INSERT INTO file_review_hashes (name, hash, user_id) VALUES (${it.key.slice(0, 300)}, ${it.hash}, ${userId})
      ON CONFLICT (name) DO UPDATE SET hash = EXCLUDED.hash, user_id = EXCLUDED.user_id, created_at = now()`
  }
}

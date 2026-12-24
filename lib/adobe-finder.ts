import JSZip from 'jszip'
import { sql } from './db'
import { getProfileExtras } from './extras'
import { getRoster } from './site'
import type { User } from './users'

// Approved finder: which of the team's templates Adobe Stock approved, and which of those are not in the sheet yet.
// Adobe closed its Stock API to contributors (Nov 2024), so a person copies the public ContestDesign portfolio page and
// pastes it here; nothing on this server visits stock.adobe.com. Pictures are compared in the browser. The Google Sheet
// is only ever read (its public export), never written.
export type FinderSettings = { open: boolean; sheet: string }
const DEFAULTS: FinderSettings = { open: false, sheet: '1V_-p_1RNzHCBG9vTAhsuVz64hMUwLBhM9dW1Q45JJ9E' }
export const SIG = /^[A-Za-z0-9+/]{704}$/ // 16 x 11 pixels x RGB as base64 (lib/picture-sig.ts)

let ready: Promise<unknown> | null = null
export async function ensureFinder() {
  ready ??= (async () => {
    await sql()`CREATE TABLE IF NOT EXISTS adobe_assets (id bigint PRIMARY KEY, title text NOT NULL, slug text NOT NULL, thumb text NOT NULL, sig text NOT NULL, added_by int, created_at timestamptz NOT NULL DEFAULT now())`
    await sql()`CREATE TABLE IF NOT EXISTS adobe_works (id bigserial PRIMARY KEY, user_id int NOT NULL, name text NOT NULL, sig text NOT NULL, mini text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (user_id, sig))`
  })().catch(error => { ready = null; throw error })
  await ready
}
export async function finderSettings(): Promise<FinderSettings> {
  const rows = await sql()`SELECT value FROM app_settings WHERE key = 'adobe_finder'`
  try { return { ...DEFAULTS, ...(rows[0] ? JSON.parse(rows[0].value as string) : {}) } } catch { return DEFAULTS }
}
export async function saveFinderSettings(s: FinderSettings) {
  await sql()`INSERT INTO app_settings (key, value) VALUES ('adobe_finder', ${JSON.stringify(s)}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`
}

// Who may use it: the super admin, and, once it is open, the people on the Team hours list whose hours are counted.
// The account must be linked to its team member by an admin (Admin > Accounts): a matching name is not enough, because
// anyone can sign up with any name.
export async function finderAccess(user: User | null, s: FinderSettings) {
  if (!user) return false
  if (user.role === 'super_admin') return true
  if (!s.open) return false
  const [{ memberName }, roster] = await Promise.all([getProfileExtras(user.id), getRoster()])
  return Boolean(memberName) && roster.some(m => m.name === memberName)
}

// ---------- The sheet (read only) ----------
type SheetIds = { at: number; ids: Map<string, string> }
let cache: (SheetIds & { sheet: string }) | null = null
const unxml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

// Every Product ID in column A of every tab, with the tab it is in. IDs inside the row's Adobe links count too, so a
// row with a mistyped ID is still recognised.
export async function parseSheet(bytes: ArrayBuffer | Uint8Array): Promise<Map<string, string>> {
  const zip = await JSZip.loadAsync(bytes)
  const text = async (p: string) => await zip.file(p)?.async('string') ?? ''
  const shared = [...(await text('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => unxml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(t => t[1]).join('')))
  const rels = new Map([...(await text('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\b[^>]*>/g)].map(m => [m[0].match(/\bId="([^"]+)"/)?.[1] ?? '', m[0].match(/\bTarget="([^"]+)"/)?.[1] ?? '']))
  const ids = new Map<string, string>()
  const add = (id: string | undefined, tab: string) => { if (id && !ids.has(id)) ids.set(id, tab) }
  for (const m of (await text('xl/workbook.xml')).matchAll(/<sheet\b[^>]*>/g)) {
    const tab = unxml(m[0].match(/\bname="([^"]*)"/)?.[1] ?? ''), target = (rels.get(m[0].match(/\br:id="([^"]+)"/)?.[1] ?? '') ?? '').replace(/^\/?(xl\/)?/, '')
    if (!target) continue
    for (const c of (await text(`xl/${target}`)).matchAll(/<c r="A\d+"([^>]*[^/>])?>([\s\S]*?)<\/c>/g)) {
      const v = c[2].match(/<v>([^<]*)<\/v>/)?.[1] ?? c[2].match(/<t[^>]*>([^<]*)<\/t>/)?.[1] ?? ''
      const value = /\bt="s"/.test(c[1] ?? '') ? shared[Number(v)] ?? '' : /\bt="/.test(c[1] ?? '') ? unxml(v) : Number.isFinite(Number(v)) && v !== '' ? String(Math.round(Number(v))) : v
      add(value.match(/(?<!\d)\d{8,11}(?!\d)/)?.[0], tab)
    }
    for (const l of (await text(`xl/${target.replace(/([^/]+)$/, '_rels/$1.rels')}`)).matchAll(/Target="([^"]*stock\.adobe\.com[^"]*)"/g)) add(l[1].match(/\/(\d{8,11})(?:[?#&/]|$)/)?.[1], tab)
  }
  return ids
}
export async function sheetIds(sheet: string, fresh = false): Promise<SheetIds | null> {
  if (!fresh && cache && cache.sheet === sheet && Date.now() - cache.at < 10 * 60000) return cache
  try {
    const res = await fetch(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheet)}/export?format=xlsx`, { cache: 'no-store', signal: AbortSignal.timeout(40_000) })
    if (!res.ok || !/sheet|octet/.test(res.headers.get('content-type') ?? '')) throw new Error(`Google answered ${res.status}`)
    const ids = await parseSheet(await res.arrayBuffer())
    if (!ids.size) throw new Error('No Product IDs found')
    cache = { at: Date.now(), ids, sheet }
    return cache
  } catch (error) { console.error('The templates sheet could not be read', error); return cache?.sheet === sheet ? cache : null }
}

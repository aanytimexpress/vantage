import { createHash } from 'node:crypto'
import { sql } from './db'

// Software Library: categories, listings, download options (Google Drive files or official links)
// and download events. Tables are created automatically, like the rest of the site.

export const LICENSES = ['Freeware', 'Open Source', 'Free for Personal Use', 'Free for Commercial Use', 'Paid Software', 'Trial Version', 'Official Download Link'] as const
export const VERIFICATION = ['Not Verified', 'Verified', 'Official Source', 'Needs Review'] as const
export const OS_LIST = ['Windows', 'macOS', 'Linux', 'Android', 'iOS', 'Web', 'Cross-platform'] as const
export const ARCH_LIST = ['64-bit', '32-bit', 'ARM64', 'Universal'] as const
export const TYPES = ['Application', 'Plugin', 'Extension', 'Script', 'Utility', 'Resource'] as const
export type Availability = 'unknown' | 'ok' | 'missing' | 'private' | 'error'

export type Category = { id: number; slug: string; name: string; description: string; icon: string; sort: number; count?: number }
export type Variant = {
  id: number; itemId: number; label: string; os: string; arch: string; version: string
  kind: 'drive' | 'external'; driveFileId: string; driveName: string; mime: string; size: number | null; modifiedAt: string | null
  availability: Availability; checkedAt: string | null; externalUrl: string; sort: number
}
export type Item = {
  id: number; slug: string; name: string; shortDesc: string; description: string; categoryId: number | null; type: string
  version: string; developer: string; website: string; license: string; verification: string; sourceNote: string; verifiedAt: string | null
  requirements: string; installSteps: string; changelog: string; hasIcon: boolean; screenshotCount: number
  featured: boolean; status: 'draft' | 'published'; downloads: number; createdAt: string; updatedAt: string
}

// Categories created the first time the library runs. Admins can rename, reorder or delete them.
const SEED: [string, string, string, string][] = [
  ['graphic-design', 'Graphic Design', 'Vector, photo and layout editors.', 'PenTool'],
  ['ui-ux-design', 'UI/UX Design', 'Interface and prototyping tools.', 'LayoutTemplate'],
  ['font-typography', 'Font & Typography', 'Manage, preview and identify fonts.', 'Type'],
  ['image-processing', 'Image Processing', 'Compress, convert, resize and clean up images.', 'Image'],
  ['screen-recording-video', 'Screen Recording & Video', 'Record your screen and edit video.', 'Video'],
  ['productivity-utilities', 'Productivity & Utilities', 'Archives, search, PDFs and everyday helpers.', 'Wrench'],
  ['color-design-resources', 'Color & Design Resources', 'Palettes, pickers, gradients, icons and mockups.', 'Palette'],
  ['plugins-extensions', 'Plugins & Extensions', 'Add-ons for design apps and browsers.', 'Puzzle'],
]

let ready: Promise<unknown> | null = null
export async function ensureSoftwareTables() {
  ready ??= (async () => {
    const db = sql()
    await db`CREATE TABLE IF NOT EXISTS software_categories (
      id serial PRIMARY KEY, slug text UNIQUE NOT NULL, name text NOT NULL, description text NOT NULL DEFAULT '',
      icon text NOT NULL DEFAULT 'Package', sort int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now())`
    await db`CREATE TABLE IF NOT EXISTS software_items (
      id serial PRIMARY KEY, slug text UNIQUE NOT NULL, name text NOT NULL, short_desc text NOT NULL DEFAULT '', description text NOT NULL DEFAULT '',
      category_id int REFERENCES software_categories(id) ON DELETE SET NULL, type text NOT NULL DEFAULT 'Application',
      version text NOT NULL DEFAULT '', developer text NOT NULL DEFAULT '', website text NOT NULL DEFAULT '',
      license text NOT NULL DEFAULT 'Freeware', verification text NOT NULL DEFAULT 'Not Verified', source_note text NOT NULL DEFAULT '', verified_at date,
      requirements text NOT NULL DEFAULT '', install_steps text NOT NULL DEFAULT '', changelog text NOT NULL DEFAULT '',
      icon text, screenshots jsonb NOT NULL DEFAULT '[]', featured boolean NOT NULL DEFAULT false, status text NOT NULL DEFAULT 'draft',
      downloads int NOT NULL DEFAULT 0, created_by int, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`
    await db`CREATE INDEX IF NOT EXISTS software_items_status ON software_items (status, updated_at DESC)`
    await db`CREATE INDEX IF NOT EXISTS software_items_category ON software_items (category_id)`
    await db`CREATE TABLE IF NOT EXISTS software_variants (
      id serial PRIMARY KEY, item_id int NOT NULL REFERENCES software_items(id) ON DELETE CASCADE,
      label text NOT NULL DEFAULT '', os text NOT NULL DEFAULT 'Windows', arch text NOT NULL DEFAULT '64-bit', version text NOT NULL DEFAULT '',
      kind text NOT NULL DEFAULT 'drive', drive_file_id text NOT NULL DEFAULT '', drive_folder_id text NOT NULL DEFAULT '', drive_name text NOT NULL DEFAULT '',
      mime text NOT NULL DEFAULT '', size bigint, modified_at timestamptz, availability text NOT NULL DEFAULT 'unknown', checked_at timestamptz,
      external_url text NOT NULL DEFAULT '', sort int NOT NULL DEFAULT 0)`
    await db`CREATE INDEX IF NOT EXISTS software_variants_item ON software_variants (item_id, sort)`
    await db`CREATE TABLE IF NOT EXISTS software_download_events (
      id bigserial PRIMARY KEY, item_id int NOT NULL, variant_id int, user_hash text NOT NULL, kind text NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`
    await db`CREATE INDEX IF NOT EXISTS software_downloads_time ON software_download_events (created_at DESC)`
    await db`CREATE INDEX IF NOT EXISTS software_downloads_item ON software_download_events (item_id, created_at DESC)`
    await db`CREATE INDEX IF NOT EXISTS software_downloads_user ON software_download_events (user_hash, created_at DESC)`
    const count = await db`SELECT count(*)::int AS n FROM software_categories`
    if (!(count[0]?.n as number)) for (const [i, [slug, name, description, icon]] of SEED.entries())
      await db`INSERT INTO software_categories (slug, name, description, icon, sort) VALUES (${slug}, ${name}, ${description}, ${icon}, ${i}) ON CONFLICT (slug) DO NOTHING`
    // Scripts (Photoshop, Illustrator and other automation scripts) came later, so it is added to libraries
    // that already exist too. It sits first in the list. An admin can still rename or move it.
    await db`INSERT INTO software_categories (slug, name, description, icon, sort) VALUES ('scripts', 'Scripts', 'Ready-made scripts for Photoshop, Illustrator and other apps.', 'FileCode2', -1) ON CONFLICT (slug) DO NOTHING`
    // Extensions (browser extensions) have their own tab in the menu and stay out of the Software list.
    await db`INSERT INTO software_categories (slug, name, description, icon, sort) VALUES ('extensions', 'Extensions', 'Browser extensions you can add to Chrome.', 'Puzzle', -2) ON CONFLICT (slug) DO NOTHING`
  })().catch(error => { ready = null; throw error })
  await ready
}

// Categories with their own tab in the menu. Their listings are left out of the main Software list.
export const OWN_TAB = ['extensions']

export const slugify = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80)
// Downloads are counted per person without storing who they are: a one-way hash of the user id.
export const userHash = (userId: number) => createHash('sha256').update(`${process.env.AUTH_SECRET ?? ''}:dl:${userId}`).digest('hex').slice(0, 24)
// Only plain https links to other sites are accepted (no javascript:, data: or local addresses).
export function safeUrl(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return ''
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || /^(localhost|127\.|10\.|192\.168\.|0\.)/.test(url.hostname)) return ''
    return url.toString().slice(0, 500)
  } catch { return '' }
}

type Row = Record<string, unknown>
const iso = (v: unknown) => v ? new Date(v as string).toISOString() : null
export const toItem = (r: Row): Item => ({
  id: r.id as number, slug: r.slug as string, name: r.name as string, shortDesc: r.short_desc as string, description: r.description as string,
  categoryId: (r.category_id as number | null) ?? null, type: r.type as string, version: r.version as string, developer: r.developer as string,
  website: r.website as string, license: r.license as string, verification: r.verification as string, sourceNote: r.source_note as string,
  verifiedAt: r.verified_at ? new Date(r.verified_at as string).toISOString().slice(0, 10) : null,
  requirements: r.requirements as string, installSteps: r.install_steps as string, changelog: r.changelog as string,
  hasIcon: Boolean(r.has_icon), screenshotCount: Number(r.shot_count ?? 0), featured: Boolean(r.featured), status: r.status as Item['status'],
  downloads: Number(r.downloads ?? 0), createdAt: iso(r.created_at)!, updatedAt: iso(r.updated_at)!,
})
export const toVariant = (r: Row): Variant => ({
  id: r.id as number, itemId: r.item_id as number, label: r.label as string, os: r.os as string, arch: r.arch as string, version: r.version as string,
  kind: r.kind === 'external' ? 'external' : 'drive', driveFileId: r.drive_file_id as string, driveName: r.drive_name as string, mime: r.mime as string,
  size: r.size === null || r.size === undefined ? null : Number(r.size), modifiedAt: iso(r.modified_at), availability: r.availability as Availability,
  checkedAt: iso(r.checked_at), externalUrl: r.external_url as string, sort: r.sort as number,
})

export async function listCategories(publishedOnly = true): Promise<Category[]> {
  await ensureSoftwareTables()
  const rows = publishedOnly
    ? await sql()`SELECT c.*, (SELECT count(*)::int FROM software_items i WHERE i.category_id = c.id AND i.status = 'published') AS count FROM software_categories c ORDER BY sort, name`
    : await sql()`SELECT c.*, (SELECT count(*)::int FROM software_items i WHERE i.category_id = c.id) AS count FROM software_categories c ORDER BY sort, name`
  return rows.map(r => ({ id: r.id as number, slug: r.slug as string, name: r.name as string, description: r.description as string, icon: r.icon as string, sort: r.sort as number, count: r.count as number }))
}

// Columns for lists: no images (they are served by /api/software/media), only whether they exist.
export const ITEM_COLUMNS = `i.id, i.slug, i.name, i.short_desc, i.description, i.category_id, i.type, i.version, i.developer, i.website, i.license, i.verification,
  i.source_note, i.verified_at, i.requirements, i.install_steps, i.changelog, (i.icon IS NOT NULL) AS has_icon, jsonb_array_length(i.screenshots) AS shot_count,
  i.featured, i.status, i.downloads, i.created_at, i.updated_at`

export async function variantsFor(itemIds: number[]) {
  if (!itemIds.length) return new Map<number, Variant[]>()
  const rows = await sql()`SELECT * FROM software_variants WHERE item_id = ANY(${itemIds}) ORDER BY sort, id`
  const map = new Map<number, Variant[]>()
  for (const r of rows) { const v = toVariant(r); map.set(v.itemId, [...(map.get(v.itemId) ?? []), v]) }
  return map
}

// A short summary of the download options, used on cards.
export function summarize(variants: Variant[]) {
  const os = [...new Set(variants.map(v => v.os).filter(Boolean))]
  const sizes = variants.map(v => v.size).filter((s): s is number => typeof s === 'number' && s > 0)
  return { os, size: sizes.length ? Math.max(...sizes) : null, official: variants.length > 0 && variants.every(v => v.kind === 'external'), options: variants.length }
}

import { sql } from './db'
import { DEFAULT_ROSTER, type RosterEntry } from './discord'

// Everything the super admin can edit about the site, kept in app_settings as JSON.
export type SiteConfig = {
  siteName: string
  tagline: string
  announcement: { show: boolean; text: string }
  developer: { show: boolean; name: string; role: string; bio: string; photoUrl: string; facebook: string; youtube: string }
  footerText: string
  allowSignup: boolean
}

export const DEFAULT_SITE: SiteConfig = {
  siteName: 'JUST BAPPI',
  tagline: 'DesignXpress work hours',
  announcement: { show: false, text: '' },
  developer: {
    show: true,
    name: 'Shahadat Hossain Bappi',
    role: 'Senior Graphic Designer',
    bio: 'Hi there! It’s me, Shahadat Hossain, Senior Graphic Designer at DesignXpress. I’ve been working in this field since 2017. I love working on web-based templates. I can also do print templates, but my first preference is web.\n\nThanks!',
    photoUrl: '/developer.jpg',
    facebook: 'https://www.facebook.com/contact.shahadat',
    youtube: 'https://www.youtube.com/@justbappi',
  },
  footerText: 'Made by Shahadat Hossain Bappi',
  allowSignup: true,
}

let ready: Promise<unknown> | null = null
async function ensureTable() {
  ready ??= sql()`CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`
    .catch(error => { ready = null; throw error })
  await ready
}
async function read<T>(key: string): Promise<T | null> {
  try {
    await ensureTable()
    const rows = await sql()`SELECT value FROM app_settings WHERE key = ${key}`
    return rows[0] ? JSON.parse(rows[0].value as string) as T : null
  } catch { return null }
}
async function write(key: string, value: unknown) {
  await ensureTable()
  await sql()`INSERT INTO app_settings (key, value) VALUES (${key}, ${JSON.stringify(value)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`
}

const text = (value: unknown, max: number, fallback = '') => typeof value === 'string' ? value.trim().slice(0, max) : fallback
// Social links must point at the real site, so nobody can slip in a look-alike address.
const link = (value: unknown, allowed: RegExp) => { const v = text(value, 300); return allowed.test(v) && !/[\s"'<>]/.test(v) ? v : '' }

export async function getSite(): Promise<SiteConfig> {
  const saved = await read<Partial<SiteConfig>>('site')
  return {
    ...DEFAULT_SITE, ...saved,
    announcement: { ...DEFAULT_SITE.announcement, ...saved?.announcement },
    developer: { ...DEFAULT_SITE.developer, ...saved?.developer },
  }
}

export function cleanSite(input: Partial<SiteConfig>): SiteConfig {
  const dev = input.developer ?? DEFAULT_SITE.developer
  const photo = text(dev.photoUrl, 500)
  return {
    siteName: text(input.siteName, 40) || DEFAULT_SITE.siteName,
    tagline: text(input.tagline, 80),
    announcement: { show: Boolean(input.announcement?.show), text: text(input.announcement?.text, 300) },
    developer: {
      show: Boolean(dev.show), name: text(dev.name, 80), role: text(dev.role, 80), bio: text(dev.bio, 1500),
      photoUrl: /^(https:\/\/|\/)[^\s"'<>]*$/.test(photo) ? photo : DEFAULT_SITE.developer.photoUrl,
      facebook: link(dev.facebook, /^https:\/\/(www\.|m\.)?(facebook|fb)\.com\//),
      youtube: link(dev.youtube, /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//),
    },
    footerText: text(input.footerText, 120),
    allowSignup: input.allowSignup !== false,
  }
}
export const setSite = (site: SiteConfig) => write('site', site)

export async function getRoster(): Promise<RosterEntry[]> {
  const saved = await read<RosterEntry[]>('team')
  return saved?.length ? saved : DEFAULT_ROSTER
}
export function cleanRoster(input: unknown): RosterEntry[] {
  if (!Array.isArray(input)) return []
  const seen = new Set<string>()
  return input.flatMap(entry => {
    const name = text((entry as RosterEntry)?.name, 80)
    const key = name.toLowerCase()
    if (!name || seen.has(key)) return []
    seen.add(key)
    const aliases = Array.isArray((entry as RosterEntry).aliases) ? (entry as RosterEntry).aliases.map(a => text(a, 60).toLowerCase()).filter(Boolean).slice(0, 10) : []
    return [{ name, aliases: [...new Set(aliases)] }]
  }).slice(0, 200)
}
export const saveRoster = (roster: RosterEntry[]) => write('team', roster)

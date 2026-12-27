import { sql } from './db'
import { later, pushNote } from './push'
import { GUIDES } from './guides'
import { getTools } from './tool-store'
import type { User } from './users'

// Site notifications (the bell in the header).
// - audience 'all': everyone, guests too (new things on the site, announcements).
// - audience 'users': every signed-in account, not guests.
// - audience 'admins': admins only (for example a new Batch access request, which they can act on).
// - audience 'user': one account (for example "your Batch access was approved").
// A notification can be scheduled (publish_at in the future): it stays hidden until then.
// Unread = newer than the account's "mark all read" time and not opened one by one; guests keep both in
// their browser.
export type Audience = 'all' | 'users' | 'admins' | 'user'
export type NoteKind = 'announcement' | 'new' | 'batch_request' | 'batch_decision'
// What a notification is about. Drives the icon, the colour and the filter tabs in the bell.
export type Category = 'announcement' | 'update' | 'tool' | 'guide' | 'software' | 'account'
export const CATEGORIES: Category[] = ['announcement', 'update', 'tool', 'guide', 'software', 'account']
export type Note = {
  id: number; audience: Audience; kind: NoteKind; category: Category; title: string; body: string; link: string
  createdAt: string; data: Record<string, unknown>
}

let ready: Promise<unknown> | null = null
export async function ensureNotificationTables() {
  ready ??= (async () => {
    await sql()`CREATE TABLE IF NOT EXISTS notifications (
      id serial PRIMARY KEY,
      audience text NOT NULL DEFAULT 'all',
      user_id int REFERENCES app_users(id) ON DELETE CASCADE,
      kind text NOT NULL DEFAULT 'announcement',
      title text NOT NULL,
      body text NOT NULL DEFAULT '',
      link text NOT NULL DEFAULT '',
      data jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_by int,
      created_at timestamptz NOT NULL DEFAULT now()
    )`
    await sql()`CREATE INDEX IF NOT EXISTS notifications_created_idx ON notifications (created_at DESC)`
    // Added later: the category (older rows get one from their kind and link) and a publish time for scheduling.
    await sql()`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS category text`
    await sql()`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS publish_at timestamptz`
    await sql()`CREATE TABLE IF NOT EXISTS notification_seen (
      user_id int PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
      seen_at timestamptz NOT NULL DEFAULT now()
    )`
    // Notifications opened one by one (the rest stay unread until "Mark all read").
    await sql()`CREATE TABLE IF NOT EXISTS notification_reads (
      user_id int NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
      note_id int NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
      read_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, note_id)
    )`
  })().catch(error => { ready = null; throw error })
  await ready
}

// Rows written before categories existed: work it out from the kind and the link.
const categoryOf = (row: Record<string, unknown>): Category => {
  const c = row.category as string | null
  if (c && (CATEGORIES as string[]).includes(c)) return c as Category
  if (row.kind === 'batch_request' || row.kind === 'batch_decision') return 'account'
  if (row.kind === 'new') return String(row.link ?? '').startsWith('/software-library') ? 'software' : 'update'
  return 'announcement'
}

// createdAt is when it went out: the publish time for a scheduled one, so unread and ordering follow it.
const toNote = (row: Record<string, unknown>): Note => ({
  id: row.id as number, audience: row.audience as Audience, kind: row.kind as NoteKind, category: categoryOf(row),
  title: row.title as string, body: row.body as string, link: row.link as string,
  createdAt: new Date((row.publish_at ?? row.created_at) as string).toISOString(), data: (row.data as Record<string, unknown>) ?? {},
})

export async function addNote(note: { audience: Audience; userId?: number | null; kind: NoteKind; category?: Category; title: string; body?: string; link?: string; data?: Record<string, unknown>; createdBy?: number | null; publishAt?: Date | null }) {
  await ensureNotificationTables()
  const rows = await sql()`
    INSERT INTO notifications (audience, user_id, kind, category, title, body, link, data, created_by, publish_at)
    VALUES (${note.audience}, ${note.userId ?? null}, ${note.kind}, ${note.category ?? null}, ${note.title.slice(0, 160)}, ${(note.body ?? '').slice(0, 1000)}, ${(note.link ?? '').slice(0, 400)}, ${JSON.stringify(note.data ?? {})}::jsonb, ${note.createdBy ?? null}, ${note.publishAt ? note.publishAt.toISOString() : null})
    RETURNING id`
  const id = rows[0].id as number
  // also to the PCs that turned on browser notifications (scheduled ones are not pushed)
  if (!note.publishAt || note.publishAt.getTime() <= Date.now()) later(() => pushNote({ ...note, id }))
  return id
}

// Never let a notification failure break the action that caused it.
export const notify = (note: Parameters<typeof addNote>[0]) => addNote(note).catch(error => { console.error('Notification failed', error); return 0 })

const isAdmin = (role?: string) => role === 'admin' || role === 'super_admin'

// What this visitor may see, newest first, without scheduled ones that are not due yet. Batch requests carry
// the request's current status so admins see whether it still needs an answer.
export async function notesFor(user: Pick<User, 'id' | 'role'> | null, limit = 50) {
  await ensureNotificationTables()
  const db = sql()
  const admin = isAdmin(user?.role)
  const uid = user?.id ?? 0
  const rows = await db`
    SELECT n.* FROM notifications n
    WHERE coalesce(n.publish_at, n.created_at) <= now()
      AND (n.audience = 'all' OR (${uid} > 0 AND n.audience = 'users') OR (${admin} AND n.audience = 'admins') OR (n.audience = 'user' AND n.user_id = ${uid}))
    ORDER BY coalesce(n.publish_at, n.created_at) DESC LIMIT ${limit}`
  const notes = rows.map(toNote)
  const requestIds = notes.filter(n => n.kind === 'batch_request').map(n => Number(n.data.userId)).filter(Boolean)
  if (admin && requestIds.length) {
    const status = await db`SELECT user_id, status FROM batch_access WHERE user_id = ANY(${requestIds})`.catch(() => [])
    const map = new Map(status.map(r => [r.user_id as number, r.status as string]))
    for (const n of notes) if (n.kind === 'batch_request') n.data = { ...n.data, status: map.get(Number(n.data.userId)) ?? 'removed' }
  }
  let seenAt: string | null = null
  let reads: number[] = []
  if (uid) {
    const ids = notes.map(n => n.id)
    const [seen, read] = await Promise.all([
      db`SELECT seen_at FROM notification_seen WHERE user_id = ${uid}`,
      ids.length ? db`SELECT note_id FROM notification_reads WHERE user_id = ${uid} AND note_id = ANY(${ids})` : Promise.resolve([]),
    ])
    seenAt = seen[0] ? new Date(seen[0].seen_at as string).toISOString() : null
    reads = read.map(r => r.note_id as number)
  }
  return { notes, seenAt, reads }
}

// "Mark all read": everything up to now.
export async function markSeen(userId: number) {
  await ensureNotificationTables()
  await sql()`INSERT INTO notification_seen (user_id, seen_at) VALUES (${userId}, now()) ON CONFLICT (user_id) DO UPDATE SET seen_at = now()`
}

// One notification opened.
export async function markRead(userId: number, noteId: number) {
  await ensureNotificationTables()
  await sql()`INSERT INTO notification_reads (user_id, note_id) SELECT ${userId}, id FROM notifications WHERE id = ${noteId} ON CONFLICT DO NOTHING`
}

export async function deleteNote(id: number) {
  await ensureNotificationTables()
  await sql()`DELETE FROM notifications WHERE id = ${id}`
}

// Admin list: everything, scheduled ones included, with the target account's name for one-person notes.
export async function allNotes(limit = 200) {
  await ensureNotificationTables()
  const rows = await sql()`
    SELECT n.*, u.email AS target_email, u.name AS target_name, c.name AS author_name
    FROM notifications n
    LEFT JOIN app_users u ON u.id = n.user_id
    LEFT JOIN app_users c ON c.id = n.created_by
    ORDER BY coalesce(n.publish_at, n.created_at) DESC LIMIT ${limit}`
  return rows.map(r => ({
    ...toNote(r),
    scheduled: new Date((r.publish_at ?? r.created_at) as string).getTime() > Date.now(),
    target: r.target_email ? { email: r.target_email as string, name: (r.target_name as string) ?? '' } : null,
    author: (r.author_name as string) ?? null,
  }))
}

// ---------- Automatic notifications ----------
// New guides, new or updated tools and new or updated Software Library items are announced to everyone.
// What was already announced is kept in app_settings ('auto_notes'). The check runs at most every 5 minutes,
// from the bell's own requests. The very first run only records what exists, so nobody gets a flood of old news.
type AutoState = { guides: string[]; tools: Record<string, string>; software: Record<string, string>; at: string }
const AUTO_KEY = 'auto_notes'
const AUTO_EVERY_MS = 5 * 60 * 1000
let lastLocalCheck = 0

async function currentState(): Promise<Omit<AutoState, 'at'> & { info: { tools: Record<string, { name: string; description: string; route: string }>; software: Record<string, { name: string; shortDesc: string }> } }> {
  const tools = (await getTools().catch(() => [])).filter(t => t.status === 'active' && t.access !== 'admin' && t.category !== 'work')
  const software = await sql()`SELECT slug, name, short_desc, version FROM software_items WHERE status = 'published'`.catch(() => [])
  return {
    guides: GUIDES.map(g => g.slug),
    tools: Object.fromEntries(tools.map(t => [t.id, t.version])),
    software: Object.fromEntries(software.map(s => [s.slug as string, String(s.version ?? '')])),
    info: {
      tools: Object.fromEntries(tools.map(t => [t.id, { name: t.name, description: t.description, route: t.route }])),
      software: Object.fromEntries(software.map(s => [s.slug as string, { name: s.name as string, shortDesc: String(s.short_desc ?? '') }])),
    },
  }
}

// Skips a note when one with the same link and title already exists (for example the Software Library
// already announced a new item when it was published).
async function announce(note: { category: Category; title: string; body: string; link: string }) {
  const dup = await sql()`SELECT 1 FROM notifications WHERE link = ${note.link} AND title = ${note.title.slice(0, 160)} LIMIT 1`
  if (dup.length) return
  await addNote({ audience: 'all', kind: 'new', ...note })
}

export async function syncAutoNotes() {
  if (Date.now() - lastLocalCheck < 60_000) return // this server instance checked a moment ago
  lastLocalCheck = Date.now()
  await ensureNotificationTables()
  await sql()`CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`
  const rows = await sql()`SELECT value FROM app_settings WHERE key = ${AUTO_KEY}`
  const oldText = rows[0]?.value as string | undefined
  const old: AutoState | null = oldText ? JSON.parse(oldText) : null
  if (old && Date.now() - new Date(old.at).getTime() < AUTO_EVERY_MS) return
  const now = await currentState()
  const next: AutoState = { guides: now.guides, tools: now.tools, software: now.software, at: new Date().toISOString() }
  const nextText = JSON.stringify(next)
  if (!old) {
    // First run: remember what exists, announce nothing.
    await sql()`INSERT INTO app_settings (key, value) VALUES (${AUTO_KEY}, ${nextText}) ON CONFLICT (key) DO NOTHING`
    return
  }
  // Claim this run: only the request that swaps the old value in for the new one sends the notes.
  const claimed = await sql()`UPDATE app_settings SET value = ${nextText}, updated_at = now() WHERE key = ${AUTO_KEY} AND value = ${oldText!} RETURNING key`
  if (!claimed.length) return
  for (const g of GUIDES.filter(g => !old.guides.includes(g.slug)))
    await announce({ category: 'guide', title: `New guide: ${g.title}`, body: g.description, link: `/guides/${g.slug}` })
  for (const [id, version] of Object.entries(now.tools)) {
    const t = now.info.tools[id]
    if (!(id in old.tools)) await announce({ category: 'tool', title: `New tool: ${t.name}`, body: t.description, link: t.route })
    else if (old.tools[id] !== version) await announce({ category: 'update', title: `${t.name} updated to v${version}`, body: t.description, link: t.route })
  }
  for (const [slug, version] of Object.entries(now.software)) {
    const s = now.info.software[slug]
    if (!(slug in old.software)) await announce({ category: 'software', title: `New download: ${s.name}`, body: s.shortDesc, link: `/software-library/${slug}` })
    else if (version && old.software[slug] !== version) await announce({ category: 'software', title: `${s.name} updated to v${version}`, body: s.shortDesc, link: `/software-library/${slug}` })
  }
}

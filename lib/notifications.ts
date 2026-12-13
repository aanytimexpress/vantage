import { sql } from './db'
import type { User } from './users'

// Site notifications (the bell in the header).
// - audience 'all': everyone, guests too (new things on the site, announcements).
// - audience 'admins': admins only (for example a new Batch access request, which they can act on).
// - audience 'user': one account (for example "your Batch access was approved").
// Unread = newer than the account's last_seen_at; guests keep that in their browser.
export type Audience = 'all' | 'admins' | 'user'
export type NoteKind = 'announcement' | 'new' | 'batch_request' | 'batch_decision'
export type Note = {
  id: number; audience: Audience; kind: NoteKind; title: string; body: string; link: string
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
    await sql()`CREATE TABLE IF NOT EXISTS notification_seen (
      user_id int PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
      seen_at timestamptz NOT NULL DEFAULT now()
    )`
  })().catch(error => { ready = null; throw error })
  await ready
}

const toNote = (row: Record<string, unknown>): Note => ({
  id: row.id as number, audience: row.audience as Audience, kind: row.kind as NoteKind,
  title: row.title as string, body: row.body as string, link: row.link as string,
  createdAt: new Date(row.created_at as string).toISOString(), data: (row.data as Record<string, unknown>) ?? {},
})

export async function addNote(note: { audience: Audience; userId?: number | null; kind: NoteKind; title: string; body?: string; link?: string; data?: Record<string, unknown>; createdBy?: number | null }) {
  await ensureNotificationTables()
  const rows = await sql()`
    INSERT INTO notifications (audience, user_id, kind, title, body, link, data, created_by)
    VALUES (${note.audience}, ${note.userId ?? null}, ${note.kind}, ${note.title.slice(0, 160)}, ${(note.body ?? '').slice(0, 1000)}, ${(note.link ?? '').slice(0, 400)}, ${JSON.stringify(note.data ?? {})}::jsonb, ${note.createdBy ?? null})
    RETURNING id`
  return rows[0].id as number
}

// Never let a notification failure break the action that caused it.
export const notify = (note: Parameters<typeof addNote>[0]) => addNote(note).catch(error => { console.error('Notification failed', error); return 0 })

const isAdmin = (role?: string) => role === 'admin' || role === 'super_admin'

// What this visitor may see, newest first. Batch requests carry the request's current status so
// admins see whether it still needs an answer.
export async function notesFor(user: Pick<User, 'id' | 'role'> | null, limit = 50) {
  await ensureNotificationTables()
  const db = sql()
  const admin = isAdmin(user?.role)
  const uid = user?.id ?? 0
  const rows = await db`
    SELECT n.* FROM notifications n
    WHERE n.audience = 'all' OR (${admin} AND n.audience = 'admins') OR (n.audience = 'user' AND n.user_id = ${uid})
    ORDER BY n.created_at DESC LIMIT ${limit}`
  const notes = rows.map(toNote)
  const requestIds = notes.filter(n => n.kind === 'batch_request').map(n => Number(n.data.userId)).filter(Boolean)
  if (admin && requestIds.length) {
    const status = await db`SELECT user_id, status FROM batch_access WHERE user_id = ANY(${requestIds})`.catch(() => [])
    const map = new Map(status.map(r => [r.user_id as number, r.status as string]))
    for (const n of notes) if (n.kind === 'batch_request') n.data = { ...n.data, status: map.get(Number(n.data.userId)) ?? 'removed' }
  }
  let seenAt: string | null = null
  if (uid) {
    const seen = await db`SELECT seen_at FROM notification_seen WHERE user_id = ${uid}`
    seenAt = seen[0] ? new Date(seen[0].seen_at as string).toISOString() : null
  }
  return { notes, seenAt }
}

export async function markSeen(userId: number) {
  await ensureNotificationTables()
  await sql()`INSERT INTO notification_seen (user_id, seen_at) VALUES (${userId}, now()) ON CONFLICT (user_id) DO UPDATE SET seen_at = now()`
}

export async function deleteNote(id: number) {
  await ensureNotificationTables()
  await sql()`DELETE FROM notifications WHERE id = ${id}`
}

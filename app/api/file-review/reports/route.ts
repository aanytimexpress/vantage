import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/session'
import { sql } from '@/lib/db'
import { canUse, getReviewSettings } from '@/lib/file-review/server'

// The problems found in each finished check, per account. Only the list and a tiny picture are kept, never the files.
export const dynamic = 'force-dynamic'
const KEEP = 300 // per account

let ready: Promise<unknown> | null = null
async function ensure() {
  ready ??= (async () => {
    await sql()`CREATE TABLE IF NOT EXISTS file_review_reports (run text PRIMARY KEY, user_id int NOT NULL, name text NOT NULL, ext text NOT NULL DEFAULT '', output text NOT NULL DEFAULT 'screen',
      fails int NOT NULL DEFAULT 0, warns int NOT NULL DEFAULT 0, issues jsonb NOT NULL DEFAULT '[]', thumb text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now())`
    await sql()`CREATE INDEX IF NOT EXISTS file_review_reports_user ON file_review_reports (user_id, created_at DESC)`
  })().catch(error => { ready = null; throw error })
  await ready
}
async function me() {
  const user = await currentUser().catch(() => null)
  return user && await canUse(user, await getReviewSettings()) ? user : null
}
const no = () => NextResponse.json({ error: 'Not available.' }, { status: 403 })
const text = (v: unknown, max: number) => typeof v === 'string' ? v.slice(0, max) : ''

export async function GET() {
  const user = await me()
  if (!user) return no()
  await ensure()
  const rows = await sql()`SELECT run, name, ext, output, fails, warns, issues, thumb, created_at FROM file_review_reports WHERE user_id = ${user.id} ORDER BY created_at DESC LIMIT ${KEEP}`
  return NextResponse.json({ reports: rows.map(r => ({ run: r.run, name: r.name, ext: r.ext, output: r.output, fails: r.fails, warns: r.warns, issues: r.issues, thumb: r.thumb, at: new Date(r.created_at as string).toISOString() })) })
}

export async function POST(request: Request) {
  const user = await me()
  if (!user) return no()
  const b = await request.json().catch(() => ({})) as Record<string, unknown>
  const run = text(b.run, 40), name = text(b.name, 300).trim()
  if (!/^[a-z0-9-]{8,40}$/i.test(run) || !name) return NextResponse.json({ error: 'Not a check.' }, { status: 400 })
  const issues = (Array.isArray(b.issues) ? b.issues : []).slice(0, 300).map((i: Record<string, unknown>) => ({ id: text(i?.id, 160), group: text(i?.group, 20), level: i?.level === 'fail' ? 'fail' : 'warn', title: text(i?.title, 200), detail: text(i?.detail, 400) })).filter(i => i.id && i.title)
  const thumb = text(b.thumb, 24_000)
  const pic = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(thumb) ? thumb : ''
  const fails = issues.filter(i => i.level === 'fail').length
  await ensure()
  // The same run saved again (after a fix or a changed choice) replaces its own row, and only its owner's.
  await sql()`INSERT INTO file_review_reports (run, user_id, name, ext, output, fails, warns, issues, thumb)
    VALUES (${run}, ${user.id}, ${name}, ${text(b.ext, 8)}, ${b.output === 'print' ? 'print' : 'screen'}, ${fails}, ${issues.length - fails}, ${JSON.stringify(issues)}::jsonb, ${pic})
    ON CONFLICT (run) DO UPDATE SET name = EXCLUDED.name, output = EXCLUDED.output, fails = EXCLUDED.fails, warns = EXCLUDED.warns, issues = EXCLUDED.issues, thumb = EXCLUDED.thumb
    WHERE file_review_reports.user_id = ${user.id}`
  await sql()`DELETE FROM file_review_reports WHERE user_id = ${user.id} AND run NOT IN (SELECT run FROM file_review_reports WHERE user_id = ${user.id} ORDER BY created_at DESC LIMIT ${KEEP})`
  return NextResponse.json({ ok: true })
}

export async function DELETE(request: Request) {
  const user = await me()
  if (!user) return no()
  const b = await request.json().catch(() => ({})) as { name?: unknown }
  const name = text(b.name, 300).trim()
  await ensure()
  if (name) await sql()`DELETE FROM file_review_reports WHERE user_id = ${user.id} AND lower(name) = ${name.toLowerCase()}`
  return NextResponse.json({ ok: true })
}

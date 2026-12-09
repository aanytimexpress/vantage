import { NextResponse } from 'next/server'
import { ensureAiTables } from '@/lib/ai'
import { tidyKeywords as tidy } from '@/lib/adobe-metadata'
import { sql } from '@/lib/db'
import { currentUser } from '@/lib/session'

// Your own saved metadata (newest first). Nobody can read or delete another person's history.
export async function GET() {
  const me = await currentUser()
  if (!me) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  await ensureAiTables()
  const rows = await sql()`SELECT id, filename, title, keywords, template_type, category, created_at FROM metadata_generations
    WHERE user_id = ${me.id} AND status = 'done' AND mode = 'all' ORDER BY created_at DESC LIMIT 300`
  return NextResponse.json({ items: rows.map(r => ({ id: Number(r.id), filename: r.filename, title: r.title ?? '', keywords: tidy(JSON.parse((r.keywords as string) || '[]')), templateType: r.template_type ?? '', category: r.category ?? null, createdAt: new Date(r.created_at as string).toISOString() })) })
}

// Manual edits to one of your saved items: title, keywords and category. The next time the same design is
// added, this edited version is what comes back.
export async function PATCH(request: Request) {
  const me = await currentUser()
  if (!me) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  await ensureAiTables()
  const body = await request.json().catch(() => ({})) as { id?: number; title?: string; keywords?: string[]; category?: number | null }
  if (!Number.isInteger(body.id)) return NextResponse.json({ error: 'Pick an item.' }, { status: 400 })
  const title = String(body.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
  const keywords = tidy(body.keywords)
  const category = Number.isInteger(body.category) && body.category! >= 1 && body.category! <= 21 ? body.category! : null
  if (!title) return NextResponse.json({ error: 'The title can’t be empty.' }, { status: 400 })
  const rows = await sql()`UPDATE metadata_generations SET title = ${title}, keywords = ${JSON.stringify(keywords)}, category = ${category}
    WHERE user_id = ${me.id} AND id = ${body.id!} RETURNING id`
  if (!rows[0]) return NextResponse.json({ error: 'That item was not found.' }, { status: 404 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(request: Request) {
  const me = await currentUser()
  if (!me) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  await ensureAiTables()
  const id = new URL(request.url).searchParams.get('id')
  if (id === 'all') await sql()`DELETE FROM metadata_generations WHERE user_id = ${me.id}`
  else if (id && /^\d+$/.test(id)) await sql()`DELETE FROM metadata_generations WHERE user_id = ${me.id} AND id = ${Number(id)}`
  else return NextResponse.json({ error: 'Pick an item.' }, { status: 400 })
  return NextResponse.json({ ok: true })
}
export const dynamic = 'force-dynamic'

// Saves metadata written or corrected by hand (no AI call): it shows in My history and comes back the next
// time the same design is added. An existing saved item for the same design is updated instead of duplicated.
export async function POST(request: Request) {
  const me = await currentUser()
  if (!me) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  await ensureAiTables()
  const body = await request.json().catch(() => ({})) as { filename?: string; imageHash?: string; title?: string; keywords?: string[]; category?: number | null; templateType?: string }
  const title = String(body.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
  const keywords = tidy(body.keywords)
  const category = Number.isInteger(body.category) && body.category! >= 1 && body.category! <= 21 ? body.category! : null
  const hash = typeof body.imageHash === 'string' && /^[a-f0-9]{64}$/.test(body.imageHash) ? body.imageHash : null
  if (!title && !keywords.length) return NextResponse.json({ error: 'Add a title or some keywords first.' }, { status: 400 })
  if (hash) {
    const updated = await sql()`UPDATE metadata_generations SET title = ${title || null}, keywords = ${JSON.stringify(keywords)}, category = ${category}
      WHERE id = (SELECT id FROM metadata_generations WHERE user_id = ${me.id} AND image_hash = ${hash} AND status = 'done' AND mode = 'all' ORDER BY created_at DESC LIMIT 1) RETURNING id`
    if (updated[0]) return NextResponse.json({ id: Number(updated[0].id), updated: true })
  }
  const rows = await sql()`INSERT INTO metadata_generations (user_id, filename, title, keywords, template_type, status, mode, image_hash, category)
    VALUES (${me.id}, ${String(body.filename ?? 'image').slice(0, 200)}, ${title || null}, ${JSON.stringify(keywords)}, ${String(body.templateType ?? '').slice(0, 60) || null}, 'done', 'all', ${hash}, ${category}) RETURNING id`
  return NextResponse.json({ id: Number(rows[0].id), updated: false })
}


import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { currentUser, isAdmin } from '@/lib/session'
import { ensureSoftwareTables, ITEM_COLUMNS, listCategories, toItem, variantsFor } from '@/lib/software'

// One software page. Drafts are visible to admins only (for the preview button).
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  await ensureSoftwareTables()
  const db = sql()
  const rows = await db`SELECT ${db.unsafe(ITEM_COLUMNS)} FROM software_items i WHERE i.slug = ${slug}`
  const item = rows[0] ? toItem(rows[0]) : null
  if (!item) return NextResponse.json({ error: 'This software was not found.' }, { status: 404 })
  if (item.status !== 'published') {
    const me = await currentUser()
    if (!isAdmin(me?.role)) return NextResponse.json({ error: 'This software was not found.' }, { status: 404 })
  }
  const variants = (await variantsFor([item.id])).get(item.id) ?? []
  const categories = await listCategories(true)
  const related = item.categoryId ? (await db`SELECT ${db.unsafe(ITEM_COLUMNS)} FROM software_items i WHERE i.status = 'published' AND i.category_id = ${item.categoryId} AND i.id <> ${item.id} ORDER BY i.downloads DESC LIMIT 4`).map(toItem) : []
  const me = await currentUser()
  const category = categories.find(c => c.id === item.categoryId) ?? null
  // Extensions link straight to their store page (a public address), so no sign-in is needed to add one.
  const isExtension = category?.slug === 'extensions'
  return NextResponse.json({
    item, category, related, signedIn: Boolean(me),
    // Visitors never see Drive IDs; the download goes through /api/downloads/<id>, which checks the file first.
    variants: variants.map(v => ({ id: v.id, label: v.label, os: v.os, arch: v.arch, version: v.version, kind: v.kind, size: v.size, modifiedAt: v.modifiedAt, filename: v.kind === 'drive' ? v.driveName : '', available: v.kind === 'external' || v.availability !== 'missing', ...(isExtension && v.kind === 'external' ? { url: v.externalUrl } : {}) })),
  })
}
export const dynamic = 'force-dynamic'

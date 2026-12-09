import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { ensureSoftwareTables, ITEM_COLUMNS, OWN_TAB, LICENSES, listCategories, OS_LIST, summarize, toItem, TYPES, variantsFor } from '@/lib/software'

const PAGE = 24

// Public library listing: search, filters, sorting and pages. Only published software.
export async function GET(request: Request) {
  await ensureSoftwareTables()
  const u = new URL(request.url).searchParams
  const q = (u.get('q') ?? '').trim().slice(0, 80)
  const cat = (u.get('cat') ?? '').trim()
  const os = OS_LIST.find(o => o === u.get('os')) ?? ''
  const license = LICENSES.find(l => l === u.get('license')) ?? ''
  const type = TYPES.find(t => t === u.get('type')) ?? ''
  const sort = ['newest', 'downloads', 'name', 'updated'].includes(u.get('sort') ?? '') ? u.get('sort')! : 'updated'
  const page = Math.max(1, Math.min(500, Number(u.get('page')) || 1))
  const db = sql()

  const categories = await listCategories(true)
  const category = categories.find(c => c.slug === cat)
  // The main Software view leaves out categories that have their own tab (Extensions).
  const hidden = cat ? [] : categories.filter(c => OWN_TAB.includes(c.slug)).map(c => c.id)
  const like = `%${q.replace(/[%_\\]/g, '')}%`
  const order = db.unsafe(sort === 'newest' ? 'i.created_at DESC' : sort === 'downloads' ? 'i.downloads DESC, i.name' : sort === 'name' ? 'lower(i.name)' : 'i.updated_at DESC')
  const where = db`i.status = 'published'
    AND (${q} = '' OR i.name ILIKE ${like} OR i.short_desc ILIKE ${like} OR i.developer ILIKE ${like} OR c.name ILIKE ${like})
    AND (${category?.id ?? 0} = 0 OR i.category_id = ${category?.id ?? 0})
    AND (i.category_id IS NULL OR NOT (i.category_id = ANY(${hidden})))
    AND (${license} = '' OR i.license = ${license})
    AND (${type} = '' OR i.type = ${type})
    AND (${os} = '' OR EXISTS (SELECT 1 FROM software_variants v WHERE v.item_id = i.id AND (v.os = ${os} OR v.os = 'Cross-platform')))`
  const [rows, total] = await Promise.all([
    db`SELECT ${db.unsafe(ITEM_COLUMNS)} FROM software_items i LEFT JOIN software_categories c ON c.id = i.category_id WHERE ${where} ORDER BY ${order} LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`,
    db`SELECT count(*)::int AS n FROM software_items i LEFT JOIN software_categories c ON c.id = i.category_id WHERE ${where}`,
  ])
  const items = rows.map(toItem)
  const first = page === 1 && !q && !cat && !os && !license && !type
  const [featuredRows, popularRows] = first ? await Promise.all([
    db`SELECT ${db.unsafe(ITEM_COLUMNS)} FROM software_items i WHERE i.status = 'published' AND i.featured AND (i.category_id IS NULL OR NOT (i.category_id = ANY(${hidden}))) ORDER BY i.updated_at DESC LIMIT 6`,
    db`SELECT ${db.unsafe(ITEM_COLUMNS)} FROM software_items i WHERE i.status = 'published' AND i.downloads > 0 AND (i.category_id IS NULL OR NOT (i.category_id = ANY(${hidden}))) ORDER BY i.downloads DESC LIMIT 6`,
  ]) : [[], []]
  const featured = featuredRows.map(toItem), popular = popularRows.map(toItem)
  const variants = await variantsFor([...new Set([...items, ...featured, ...popular].map(i => i.id))])
  const card = (i: ReturnType<typeof toItem>) => ({ ...i, description: '', changelog: '', installSteps: '', requirements: '', sourceNote: '', ...summarize(variants.get(i.id) ?? []) })
  return NextResponse.json({
    items: items.map(card), total: total[0]?.n ?? 0, page, pages: Math.max(1, Math.ceil((total[0]?.n as number ?? 0) / PAGE)),
    featured: featured.map(card), popular: popular.map(card),
    categories: cat ? categories : categories.filter(c => !OWN_TAB.includes(c.slug)), filters: { os: OS_LIST, licenses: LICENSES, types: TYPES },
  }, { headers: { 'Cache-Control': 'no-store' } })
}
export const dynamic = 'force-dynamic'

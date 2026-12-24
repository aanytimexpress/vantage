import { NextResponse } from 'next/server'
import { ensureFinder, finderAccess, finderSettings, saveFinderSettings, sheetIds, SIG } from '@/lib/adobe-finder'
import { sql } from '@/lib/db'
import { logActivity } from '@/lib/extras'
import { currentUser } from '@/lib/session'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
const LIMIT = 1500 // newest assets compared; about five months of approvals

export async function GET(request: Request) {
  const me = await currentUser()
  if (!me) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const s = await finderSettings()
  if (!(await finderAccess(me, s))) return NextResponse.json({ allowed: false })
  await ensureFinder()
  const [assets, works, sheet] = await Promise.all([
    sql()`SELECT id::text, title, slug, thumb, sig, created_at FROM adobe_assets ORDER BY adobe_assets.id DESC LIMIT ${LIMIT}`,
    sql()`SELECT id::text, name, sig, mini, created_at FROM adobe_works WHERE user_id = ${me.id} ORDER BY adobe_works.id DESC LIMIT 800`,
    sheetIds(s.sheet, new URL(request.url).searchParams.get('fresh') === '1'),
  ])
  const [last] = await sql()`SELECT max(created_at) AS at FROM adobe_assets`
  return NextResponse.json({
    allowed: true, isSuper: me.role === 'super_admin', open: s.open, updatedAt: last?.at ? new Date(last.at as string).toISOString() : null,
    sheetAt: sheet ? new Date(sheet.at).toISOString() : null,
    // tab: where it is in the sheet, null when it isn't there, undefined when the sheet could not be read.
    assets: assets.map(a => ({ id: a.id, title: a.title, slug: a.slug, thumb: a.thumb, sig: a.sig, ...(sheet ? { tab: sheet.ids.get(a.id as string) ?? null } : {}) })),
    works: works.map(w => ({ id: w.id, name: w.name, sig: w.sig, mini: w.mini })),
  })
}

export async function POST(request: Request) {
  const me = await currentUser()
  const s = await finderSettings()
  if (!me || !(await finderAccess(me, s))) return NextResponse.json({ error: 'Only team members can use this.' }, { status: 403 })
  const b = await request.json().catch(() => ({})) as { action?: string; items?: Record<string, unknown>[]; ids?: unknown[]; open?: boolean }
  const list = Array.isArray(b.items) ? b.items.slice(0, 200) : []
  const text = (v: unknown, max: number) => typeof v === 'string' ? v.trim().slice(0, max) : ''
  await ensureFinder()

  if (b.action === 'assets') {
    const good = list.map(i => ({ id: text(i.id, 12), title: text(i.title, 200), slug: text(i.slug, 200), thumb: text(i.thumb, 300), sig: text(i.sig, 704) }))
      .filter(i => /^\d{8,11}$/.test(i.id) && i.title && /^[\w%.-]*$/.test(i.slug) && /^https:\/\/[a-z0-9]+\.ftcdn\.net\/[\w/.-]+$/.test(i.thumb) && SIG.test(i.sig))
    if (good.length) await sql()`INSERT INTO adobe_assets (id, title, slug, thumb, sig, added_by)
      SELECT (x->>'id')::bigint, x->>'title', x->>'slug', x->>'thumb', x->>'sig', ${me.id} FROM jsonb_array_elements(${JSON.stringify(good)}::jsonb) x ON CONFLICT (id) DO NOTHING`
    return NextResponse.json({ saved: good.length })
  }
  if (b.action === 'works') {
    const good = list.map(i => ({ name: text(i.name, 160) || 'Untitled', sig: text(i.sig, 704), mini: text(i.mini, 24_000) })).filter(i => SIG.test(i.sig) && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(i.mini))
    if (good.length) await sql()`INSERT INTO adobe_works (user_id, name, sig, mini)
      SELECT ${me.id}, x->>'name', x->>'sig', x->>'mini' FROM jsonb_array_elements(${JSON.stringify(good)}::jsonb) x ON CONFLICT (user_id, sig) DO NOTHING`
    return NextResponse.json({ saved: good.length })
  }
  if (b.action === 'forget') {
    const ids = (Array.isArray(b.ids) ? b.ids : []).map(Number).filter(Number.isSafeInteger).slice(0, 800)
    if (ids.length) await sql()`DELETE FROM adobe_works WHERE user_id = ${me.id} AND id = ANY(${ids})`
    return NextResponse.json({ ok: true })
  }
  if (b.action === 'open' && me.role === 'super_admin') {
    await saveFinderSettings({ ...s, open: b.open === true })
    await logActivity(me, b.open ? 'Opened Approved finder to the team' : 'Closed Approved finder')
    return NextResponse.json({ ok: true })
  }
  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
}

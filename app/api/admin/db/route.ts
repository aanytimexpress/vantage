import { NextResponse } from 'next/server'
import { readBody, str } from '@/lib/auth-route'
import { DbAdminError, deleteRow, history, insertRow, listTables, readRow, readRows, runSql, undo, updateRow, type Key } from '@/lib/db-admin'
import { logActivity } from '@/lib/extras'
import { currentUser, FRESH_MINUTES, sessionAgeMinutes } from '@/lib/session'

export const dynamic = 'force-dynamic'

const fail = (error: unknown) => {
  if (error instanceof DbAdminError) return NextResponse.json({ error: error.message }, { status: error.status })
  // Database errors (a bad value, a broken constraint, a typo in SQL) go back to the super admin as they are.
  const message = error instanceof Error ? error.message : 'Something went wrong.'
  console.error('Database admin action failed', error)
  return NextResponse.json({ error: message }, { status: 400 })
}

async function superAdmin() {
  const me = await currentUser().catch(() => null)
  return me?.role === 'super_admin' ? me : null
}

const parseKey = (value: unknown): Key => {
  if (typeof value === 'string') { try { return JSON.parse(value) as Key } catch { return {} } }
  return (value ?? {}) as Key
}

// GET ?view=tables | ?table=name&page=&size=&q=&sort=&dir= | ?table=name&key={json} | ?view=history
export async function GET(request: Request) {
  if (!(await superAdmin())) return NextResponse.json({ error: 'Super admin only.' }, { status: 403 })
  if (await sessionAgeMinutes() > FRESH_MINUTES) return NextResponse.json({ error: 'For safety, sign out and sign in again to use this (needed every 12 hours).', code: 'reauth' }, { status: 403 })
  const p = new URL(request.url).searchParams
  try {
    if (p.get('view') === 'history') return NextResponse.json({ history: await history(200) })
    const table = p.get('table')
    if (!table) return NextResponse.json({ tables: await listTables() })
    if (p.get('key')) return NextResponse.json(await readRow(table, parseKey(p.get('key'))))
    return NextResponse.json(await readRows(table, {
      page: Number(p.get('page')) || 1, size: Number(p.get('size')) || 50, search: p.get('q') ?? '',
      sort: p.get('sort') ?? '', dir: p.get('dir') === 'asc' ? 'asc' : 'desc',
    }))
  } catch (error) { return fail(error) }
}

// POST { op: 'update' | 'insert' | 'delete' | 'undo' | 'sql', table, key, values, id, query }
export async function POST(request: Request) {
  const me = await superAdmin()
  if (!me) return NextResponse.json({ error: 'Super admin only.' }, { status: 403 })
  if (await sessionAgeMinutes() > FRESH_MINUTES) return NextResponse.json({ error: 'For safety, sign out and sign in again to use this (needed every 12 hours).', code: 'reauth' }, { status: 403 })
  const body = await readBody(request)
  const table = str(body.table)
  const values = (body.values ?? {}) as Record<string, unknown>
  try {
    switch (body.op) {
      case 'update': {
        const res = await updateRow(me, table, parseKey(body.key), values)
        await logActivity(me, 'Edited a database row', `${table} ${JSON.stringify(body.key)}`)
        return NextResponse.json(res)
      }
      case 'insert': {
        const res = await insertRow(me, table, values)
        await logActivity(me, 'Added a database row', table)
        return NextResponse.json(res)
      }
      case 'delete': {
        await deleteRow(me, table, parseKey(body.key))
        await logActivity(me, 'Deleted a database row', `${table} ${JSON.stringify(body.key)}`)
        return NextResponse.json({ ok: true })
      }
      case 'undo': {
        await undo(me, Number(body.id))
        await logActivity(me, 'Undid a database change', `#${body.id}`)
        return NextResponse.json({ ok: true })
      }
      case 'sql': {
        const res = await runSql(me, str(body.query))
        return NextResponse.json(res)
      }
      default: return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
    }
  } catch (error) { return fail(error) }
}

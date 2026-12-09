import { sql } from './db'

// The Database section of the super admin panel: browse every table, edit, add and delete rows,
// run SQL, and undo changes. Table and column names always come from the database's own catalog,
// never straight from the request, and every value is sent as a query parameter.

export type Column = { name: string; type: string; udt: string; nullable: boolean; hasDefault: boolean }
export type TableInfo = { name: string; rows: number; columns: Column[]; pk: string[] }
export type Key = Record<string, unknown>

const LOG = 'db_change_log'
const PREVIEW = 240 // characters of a long value shown in the table view; the editor loads the full row

const q = (name: string) => `"${name.replace(/"/g, '""')}"`

export async function ensureChangeLog() {
  await sql()`CREATE TABLE IF NOT EXISTS db_change_log (
    id serial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), actor_id integer, actor_name text,
    table_name text NOT NULL, op text NOT NULL, row_key jsonb, before jsonb, after jsonb, undone_at timestamptz)`
}

export async function listTables(): Promise<TableInfo[]> {
  const db = sql()
  const cols = await db.query(`SELECT c.table_name, c.column_name, c.data_type, c.udt_name, c.is_nullable, c.column_default
    FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE' ORDER BY c.table_name, c.ordinal_position`) as Record<string, string | null>[]
  const pks = await db.query(`SELECT tc.table_name, kcu.column_name FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema
    WHERE tc.table_schema = 'public' AND tc.constraint_type = 'PRIMARY KEY' ORDER BY kcu.ordinal_position`) as Record<string, string>[]
  const map = new Map<string, TableInfo>()
  for (const c of cols) {
    const name = c.table_name as string
    if (!map.has(name)) map.set(name, { name, rows: 0, columns: [], pk: [] })
    map.get(name)!.columns.push({ name: c.column_name as string, type: c.data_type as string, udt: c.udt_name as string, nullable: c.is_nullable === 'YES', hasDefault: c.column_default !== null })
  }
  for (const p of pks) map.get(p.table_name)?.pk.push(p.column_name)
  const tables = [...map.values()]
  await Promise.all(tables.map(async t => {
    const r = await db.query(`SELECT count(*)::int AS n FROM ${q(t.name)}`) as { n: number }[]
    t.rows = r[0]?.n ?? 0
  }))
  return tables
}

export async function tableInfo(name: string) {
  const t = (await listTables()).find(x => x.name === name)
  if (!t) throw new DbAdminError(404, 'That table doesn’t exist.')
  return t
}

export class DbAdminError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

const isJson = (c: Column) => c.udt === 'json' || c.udt === 'jsonb'

// Long text and big JSON are cut short in the table view so a page stays light.
function preview(row: Record<string, unknown>) {
  const out: Record<string, unknown> = {}
  const cut: string[] = []
  for (const [k, v] of Object.entries(row)) {
    const text = v !== null && typeof v === 'object' && !(v instanceof Date) ? JSON.stringify(v) : v
    if (typeof text === 'string' && text.length > PREVIEW) { out[k] = text.slice(0, PREVIEW) + '…'; cut.push(k) }
    else out[k] = v
  }
  return { row: out, cut }
}

// The key that finds one row: its primary key, or Postgres's row address (ctid) for tables without one.
function keyOf(t: TableInfo, row: Record<string, unknown>): Key {
  if (t.pk.length) return Object.fromEntries(t.pk.map(k => [k, row[k]]))
  return { ctid: row.ctid }
}

function where(t: TableInfo, key: Key, start: number) {
  const cols = t.pk.length ? t.pk : ['ctid']
  const params: unknown[] = []
  const parts = cols.map((c, i) => {
    if (!(c in key)) throw new DbAdminError(400, 'The row key is incomplete.')
    params.push(key[c] === null || key[c] === undefined ? null : String(key[c]))
    if (c === 'ctid') return `ctid = $${start + i}::tid`
    const col = t.columns.find(x => x.name === c)!
    return `${q(c)} = $${start + i}::${q(col.udt)}`
  })
  return { sql: parts.join(' AND '), params }
}

export async function readRows(name: string, opts: { page: number; size: number; search: string; sort: string; dir: 'asc' | 'desc' }) {
  const t = await tableInfo(name)
  const db = sql()
  const size = Math.min(Math.max(opts.size, 10), 200)
  const page = Math.max(opts.page, 1)
  const params: unknown[] = []
  let filter = ''
  if (opts.search.trim()) { params.push(`%${opts.search.trim()}%`); filter = `WHERE r::text ILIKE $1` }
  const sortCol = t.columns.find(c => c.name === opts.sort)?.name ?? t.pk[0] ?? t.columns[0]?.name
  const order = sortCol ? `ORDER BY r.${q(sortCol)} ${opts.dir === 'asc' ? 'ASC' : 'DESC'} NULLS LAST` : ''
  const extra = t.pk.length ? '' : ', r.ctid::text AS ctid'
  const rows = await db.query(`SELECT r.*${extra} FROM ${q(name)} r ${filter} ${order} LIMIT ${size} OFFSET ${(page - 1) * size}`, params) as Record<string, unknown>[]
  const total = await db.query(`SELECT count(*)::int AS n FROM ${q(name)} r ${filter}`, params) as { n: number }[]
  return { table: t, total: total[0]?.n ?? 0, page, size, sort: sortCol, dir: opts.dir, rows: rows.map(r => ({ key: keyOf(t, r), ...preview(r) })) }
}

async function fetchRow(t: TableInfo, key: Key) {
  const w = where(t, key, 1)
  const extra = t.pk.length ? '' : ', ctid::text AS ctid'
  const rows = await sql().query(`SELECT *${extra} FROM ${q(t.name)} WHERE ${w.sql} LIMIT 1`, w.params) as Record<string, unknown>[]
  return rows[0] ?? null
}

export async function readRow(name: string, key: Key) {
  const t = await tableInfo(name)
  const row = await fetchRow(t, key)
  if (!row) throw new DbAdminError(404, 'That row is gone. Refresh the table.')
  return { table: t, row }
}

// Values arrive as text from the editor (null means SQL NULL) and are cast to each column's own type.
function valueParam(c: Column, value: unknown) {
  if (value === null || value === undefined) return null
  if (isJson(c) && typeof value !== 'string') return JSON.stringify(value)
  return String(value)
}

type Actor = { id: number; name: string }

async function log(actor: Actor, table: string, op: string, key: Key | null, before: unknown, after: unknown) {
  await ensureChangeLog()
  await sql()`INSERT INTO db_change_log (actor_id, actor_name, table_name, op, row_key, before, after)
    VALUES (${actor.id}, ${actor.name}, ${table}, ${op}, ${key ? JSON.stringify(key) : null}::jsonb, ${before === null ? null : JSON.stringify(before)}::jsonb, ${after === null ? null : JSON.stringify(after)}::jsonb)`
}

export async function updateRow(actor: Actor, name: string, key: Key, values: Record<string, unknown>) {
  const t = await tableInfo(name)
  if (name === LOG) throw new DbAdminError(400, 'The change history can’t be edited.')
  const before = await fetchRow(t, key)
  if (!before) throw new DbAdminError(404, 'That row is gone. Refresh the table.')
  const cols = Object.keys(values).filter(k => t.columns.some(c => c.name === k))
  if (!cols.length) return { row: before }
  const params: unknown[] = []
  const sets = cols.map(k => {
    const c = t.columns.find(x => x.name === k)!
    params.push(valueParam(c, values[k]))
    return `${q(k)} = $${params.length}::${q(c.udt)}`
  })
  const w = where(t, key, params.length + 1)
  const rows = await sql().query(`UPDATE ${q(name)} SET ${sets.join(', ')} WHERE ${w.sql} RETURNING *`, [...params, ...w.params]) as Record<string, unknown>[]
  const after = rows[0] ?? null
  await log(actor, name, 'update', t.pk.length ? keyOf(t, after ?? before) : null, stripCtid(before), after)
  return { row: after }
}

export async function insertRow(actor: Actor, name: string, values: Record<string, unknown>) {
  const t = await tableInfo(name)
  if (name === LOG) throw new DbAdminError(400, 'The change history can’t be edited.')
  const cols = Object.keys(values).filter(k => t.columns.some(c => c.name === k))
  const params = cols.map(k => valueParam(t.columns.find(x => x.name === k)!, values[k]))
  const text = cols.length
    ? `INSERT INTO ${q(name)} (${cols.map(q).join(', ')}) VALUES (${cols.map((k, i) => `$${i + 1}::${q(t.columns.find(x => x.name === k)!.udt)}`).join(', ')}) RETURNING *`
    : `INSERT INTO ${q(name)} DEFAULT VALUES RETURNING *`
  const rows = await sql().query(text, params) as Record<string, unknown>[]
  const after = rows[0] ?? null
  await log(actor, name, 'insert', t.pk.length && after ? keyOf(t, after) : null, null, after)
  return { row: after }
}

export async function deleteRow(actor: Actor, name: string, key: Key) {
  const t = await tableInfo(name)
  if (name === LOG) throw new DbAdminError(400, 'The change history can’t be edited.')
  const before = await fetchRow(t, key)
  if (!before) throw new DbAdminError(404, 'That row is already gone.')
  const w = where(t, key, 1)
  await sql().query(`DELETE FROM ${q(name)} WHERE ${w.sql}`, w.params)
  await log(actor, name, 'delete', t.pk.length ? keyOf(t, before) : null, stripCtid(before), null)
}

function stripCtid(row: Record<string, unknown> | null) {
  if (!row) return row
  const { ctid: _ctid, ...rest } = row
  void _ctid
  return rest
}

// Runs any SQL the super admin types. Reads come back as rows; every statement is written to the history.
export async function runSql(actor: Actor, text: string) {
  const query = text.trim().replace(/;\s*$/, '')
  if (!query) throw new DbAdminError(400, 'Type a query first.')
  const started = Date.now()
  const rows = await sql().query(query) as Record<string, unknown>[]
  const readOnly = /^(select|with|show|explain|table)\b/i.test(query)
  if (!readOnly) await log(actor, '(sql)', 'sql', null, null, { query: query.slice(0, 5000) })
  return { rows: rows.slice(0, 500), total: rows.length, ms: Date.now() - started }
}

export async function history(limit = 100) {
  await ensureChangeLog()
  return await sql()`SELECT id, at, actor_name, table_name, op, row_key, undone_at,
    left(before::text, ${PREVIEW}) AS before, left(after::text, ${PREVIEW}) AS after
    FROM db_change_log ORDER BY id DESC LIMIT ${limit}`
}

// Puts a row back the way it was before an edit, insert or delete.
export async function undo(actor: Actor, id: number) {
  await ensureChangeLog()
  const rows = await sql()`SELECT * FROM db_change_log WHERE id = ${id}` as Record<string, unknown>[]
  const entry = rows[0]
  if (!entry) throw new DbAdminError(404, 'That change isn’t in the history.')
  if (entry.undone_at) throw new DbAdminError(409, 'That change was already undone.')
  if (entry.op === 'sql' || !entry.row_key) throw new DbAdminError(400, 'SQL statements and tables without a primary key can’t be undone automatically.')
  const name = entry.table_name as string
  const t = await tableInfo(name)
  const key = entry.row_key as Key
  const before = entry.before as Record<string, unknown> | null
  if (entry.op === 'insert') {
    const w = where(t, key, 1)
    await sql().query(`DELETE FROM ${q(name)} WHERE ${w.sql}`, w.params)
  } else if (entry.op === 'delete' && before) {
    const cols = Object.keys(before).filter(k => t.columns.some(c => c.name === k))
    await sql().query(`INSERT INTO ${q(name)} (${cols.map(q).join(', ')}) VALUES (${cols.map((k, i) => `$${i + 1}::${q(t.columns.find(x => x.name === k)!.udt)}`).join(', ')})`,
      cols.map(k => valueParam(t.columns.find(x => x.name === k)!, before[k])))
  } else if (entry.op === 'update' && before) {
    const cols = Object.keys(before).filter(k => t.columns.some(c => c.name === k))
    const params = cols.map(k => valueParam(t.columns.find(x => x.name === k)!, before[k]))
    const w = where(t, key, params.length + 1)
    await sql().query(`UPDATE ${q(name)} SET ${cols.map((k, i) => `${q(k)} = $${i + 1}::${q(t.columns.find(x => x.name === k)!.udt)}`).join(', ')} WHERE ${w.sql}`, [...params, ...w.params])
  }
  await sql()`UPDATE db_change_log SET undone_at = now() WHERE id = ${id}`
  await log(actor, name, 'undo', key, null, { undid: id })
}

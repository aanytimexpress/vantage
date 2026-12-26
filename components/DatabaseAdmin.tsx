'use client'

import { useCallback, useEffect, useState } from 'react'
import { ArrowDown } from '@/components/icons/ArrowDown'
import { ArrowUp } from '@/components/icons/ArrowUp'
import { ChevronLeft } from '@/components/icons/ChevronLeft'
import { ChevronRight } from '@/components/icons/ChevronRight'
import { Database } from '@/components/icons/Database'
import { History } from '@/components/icons/History'
import { Loader2 } from 'lucide-react'
import { Pencil } from '@/components/icons/Pencil'
import { Play } from '@/components/icons/Play'
import { Plus } from '@/components/icons/Plus'
import { RefreshCw } from '@/components/icons/RefreshCw'
import { Search } from '@/components/icons/Search'
import { Table2 } from '@/components/icons/Table2'
import { Trash2 } from '@/components/icons/Trash2'
import { Undo2 } from '@/components/icons/Undo2'
import { X } from '@/components/icons/X'
import './database-admin.css'

type Column = { name: string; type: string; udt: string; nullable: boolean; hasDefault: boolean }
type TableInfo = { name: string; rows: number; columns: Column[]; pk: string[] }
type Row = { key: Record<string, unknown>; row: Record<string, unknown>; cut: string[] }
type Page = { table: TableInfo; total: number; page: number; size: number; sort: string; dir: 'asc' | 'desc'; rows: Row[] }
type Change = { id: number; at: string; actor_name: string; table_name: string; op: string; row_key: unknown; undone_at: string | null; before: string | null; after: string | null }
type View = { kind: 'table'; name: string } | { kind: 'sql' } | { kind: 'history' }
type Editing = { mode: 'edit' | 'add'; key?: Record<string, unknown>; values: Record<string, string>; nulls: Record<string, boolean>; original: Record<string, string> }

const isJson = (c: Column) => c.udt === 'json' || c.udt === 'jsonb'
const asText = (v: unknown) => v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v)
const cell = (v: unknown) => v === null || v === undefined ? <i className="dbx-null">NULL</i> : typeof v === 'boolean' ? String(v) : typeof v === 'object' ? JSON.stringify(v) : String(v)
const when = (s: string) => new Date(s).toLocaleString()

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { cache: 'no-store', ...init, headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) } })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || `Request failed (${r.status})`)
  return d as T
}
const post = <T,>(body: unknown) => call<T>('/api/admin/db', { method: 'POST', body: JSON.stringify(body) })

// Super admin only: every table in the database, like the Neon/Vercel table editor.
export default function DatabaseAdmin() {
  const [tables, setTables] = useState<TableInfo[] | null>(null)
  const [view, setView] = useState<View | null>(null)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')

  const loadTables = useCallback(async () => {
    try { setTables((await call<{ tables: TableInfo[] }>('/api/admin/db')).tables) } catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => { loadTables() }, [loadTables])
  const flash = (text: string) => { setNote(text); setError(''); window.setTimeout(() => setNote(n => n === text ? '' : n), 3500) }

  return <div className="dbx">
    <section className="head"><div><h1><Database size={26} aria-hidden="true" /> Database</h1><p>Every table on the site. Click a table to see, search, edit, add or delete rows. Each change is saved in the history and can be undone.</p></div>
      <a className="btn ghost" href="/api/admin/backup" download>Download full backup</a></section>
    {error && <div className="alert" role="alert"><div><strong>That didn’t work</strong><p>{error}</p></div><button className="x" onClick={() => setError('')} aria-label="Dismiss"><X size={16} /></button></div>}
    {note && <div className="adm-done" role="status">{note}</div>}
    <div className="dbx-layout">
      <aside className="dbx-side">
        <div className="dbx-side-tools">
          <button className={view?.kind === 'sql' ? 'on' : ''} onClick={() => setView({ kind: 'sql' })}><Play size={15} /> SQL editor</button>
          <button className={view?.kind === 'history' ? 'on' : ''} onClick={() => setView({ kind: 'history' })}><History size={15} /> Change history</button>
        </div>
        <h3>Tables {tables && <span>{tables.length}</span>}<button className="dbx-icon" onClick={loadTables} aria-label="Refresh tables"><RefreshCw size={14} /></button></h3>
        {!tables ? <p className="dbx-muted"><Loader2 className="spin" size={15} /> Loading…</p> : <ul>
          {tables.map(t => <li key={t.name}><button className={view?.kind === 'table' && view.name === t.name ? 'on' : ''} onClick={() => setView({ kind: 'table', name: t.name })}>
            <Table2 size={14} aria-hidden="true" /><span>{t.name}</span><em>{t.rows.toLocaleString()}</em></button></li>)}
        </ul>}
      </aside>
      <div className="dbx-main">
        {!view && <div className="dbx-empty"><Database size={32} /><p>Pick a table on the left, or open the SQL editor.</p></div>}
        {view?.kind === 'table' && <TableView key={view.name} name={view.name} onError={setError} onDone={(t) => { flash(t); loadTables() }} />}
        {view?.kind === 'sql' && <SqlView onError={setError} onDone={() => loadTables()} />}
        {view?.kind === 'history' && <HistoryView onError={setError} onDone={(t) => { flash(t); loadTables() }} />}
      </div>
    </div>
  </div>
}

function TableView({ name, onError, onDone }: { name: string; onError: (e: string) => void; onDone: (t: string) => void }) {
  const [data, setData] = useState<Page | null>(null)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('')
  const [dir, setDir] = useState<'asc' | 'desc'>('desc')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<Editing | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    try { setData(await call<Page>(`/api/admin/db?${new URLSearchParams({ table: name, page: String(page), size: '50', q: query, sort, dir })}`)) }
    catch (e) { onError((e as Error).message) } finally { setBusy(false) }
  }, [name, page, query, sort, dir, onError])
  useEffect(() => { load() }, [load])

  const t = data?.table
  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1
  const sortBy = (col: string) => { if (data?.sort === col) setDir(d => d === 'asc' ? 'desc' : 'asc'); else { setSort(col); setDir('asc') }; setPage(1) }

  const openEdit = async (r: Row) => {
    try {
      const full = await call<{ row: Record<string, unknown> }>(`/api/admin/db?${new URLSearchParams({ table: name, key: JSON.stringify(r.key) })}`)
      const values: Record<string, string> = {}, nulls: Record<string, boolean> = {}
      for (const c of t!.columns) { values[c.name] = asText(full.row[c.name]); nulls[c.name] = full.row[c.name] === null }
      setEditing({ mode: 'edit', key: r.key, values, nulls, original: { ...values, ...Object.fromEntries(Object.entries(nulls).map(([k, v]) => [`__null_${k}`, String(v)])) } })
    } catch (e) { onError((e as Error).message) }
  }
  const openAdd = () => {
    const values: Record<string, string> = {}, nulls: Record<string, boolean> = {}
    for (const c of t!.columns) { values[c.name] = ''; nulls[c.name] = c.nullable && !c.hasDefault }
    setEditing({ mode: 'add', values, nulls, original: {} })
  }
  const remove = async (r: Row) => {
    if (!window.confirm(`Delete this row from ${name}?\n\n${JSON.stringify(r.key)}\n\nIt is saved in the change history, so you can undo it there.`)) return
    try { await post({ op: 'delete', table: name, key: r.key }); onDone('Row deleted. You can undo it in Change history.'); load() } catch (e) { onError((e as Error).message) }
  }

  const save = async () => {
    if (!editing || !t) return
    const values: Record<string, unknown> = {}
    for (const c of t.columns) {
      const isNull = editing.nulls[c.name]
      if (editing.mode === 'add') {
        if (isNull || (editing.values[c.name] === '' && c.hasDefault)) continue // let the database fill defaults (ids, dates)
      } else if (editing.values[c.name] === editing.original[c.name] && String(isNull) === editing.original[`__null_${c.name}`]) continue
      if (!isNull && isJson(c)) { try { JSON.parse(editing.values[c.name]) } catch { onError(`${c.name}: that isn’t valid JSON.`); return } }
      values[c.name] = isNull ? null : editing.values[c.name]
    }
    if (editing.mode === 'edit' && !Object.keys(values).length) { setEditing(null); return }
    if (editing.mode === 'edit' && !window.confirm(`Save changes to ${Object.keys(values).join(', ')} in ${name}?`)) return
    try {
      await post(editing.mode === 'add' ? { op: 'insert', table: name, values } : { op: 'update', table: name, key: editing.key, values })
      setEditing(null); onDone(editing.mode === 'add' ? 'Row added.' : 'Saved. You can undo it in Change history.'); load()
    } catch (e) { onError((e as Error).message) }
  }

  return <section className="dbx-panel">
    <div className="dbx-bar">
      <h2><Table2 size={18} /> {name} {data && <span>{data.total.toLocaleString()} rows</span>}</h2>
      <form className="dbx-search" onSubmit={e => { e.preventDefault(); setPage(1); setQuery(search) }}>
        <Search size={15} aria-hidden="true" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search every column" aria-label="Search rows" />
        {query && <button type="button" onClick={() => { setSearch(''); setQuery(''); setPage(1) }} aria-label="Clear search"><X size={14} /></button>}
      </form>
      <button className="btn ghost" onClick={load} disabled={busy}><RefreshCw size={15} className={busy ? 'spin' : ''} /> Refresh</button>
      {t && name !== 'db_change_log' && <button className="btn primary" onClick={openAdd}><Plus size={15} /> Add row</button>}
    </div>
    {t && <p className="dbx-cols">{t.columns.map(c => <span key={c.name} title={`${c.type}${c.nullable ? ', can be empty' : ''}`}>{t.pk.includes(c.name) && <b>key </b>}{c.name}<em>{c.udt}</em></span>)}</p>}
    {!data ? <p className="dbx-muted"><Loader2 className="spin" size={15} /> Loading rows…</p> : !data.rows.length ? <p className="dbx-muted">{query ? 'Nothing matches that search.' : 'This table is empty.'}</p> :
      <div className="dbx-grid-wrap"><table className="dbx-grid">
        <thead><tr><th className="dbx-act" />{t!.columns.map(c => <th key={c.name}><button onClick={() => sortBy(c.name)}>{c.name}{data.sort === c.name && (data.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}</button></th>)}</tr></thead>
        <tbody>{data.rows.map((r, i) => <tr key={i}>
          <td className="dbx-act">{name !== 'db_change_log' && <><button onClick={() => openEdit(r)} aria-label="Edit row" title="Edit"><Pencil size={14} /></button><button className="del" onClick={() => remove(r)} aria-label="Delete row" title="Delete"><Trash2 size={14} /></button></>}</td>
          {t!.columns.map(c => <td key={c.name} className={r.cut.includes(c.name) ? 'cut' : ''} onDoubleClick={() => name !== 'db_change_log' && openEdit(r)}>{cell(r.row[c.name])}</td>)}
        </tr>)}</tbody>
      </table></div>}
    {data && pages > 1 && <div className="dbx-pager">
      <button className="btn ghost" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft size={15} /> Prev</button>
      <span>Page {page} of {pages}</span>
      <button className="btn ghost" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Next <ChevronRight size={15} /></button>
    </div>}

    {editing && t && <div className="dbx-modal" role="dialog" aria-modal="true" aria-label={editing.mode === 'add' ? 'Add row' : 'Edit row'} onClick={() => setEditing(null)}>
      <div className="dbx-sheet" onClick={e => e.stopPropagation()}>
        <header><h3>{editing.mode === 'add' ? `Add a row to ${name}` : `Edit row in ${name}`}</h3><button className="dbx-icon" onClick={() => setEditing(null)} aria-label="Close"><X size={18} /></button></header>
        {editing.mode === 'add' && <p className="dbx-muted">Leave a field empty to let the database fill it (ids, dates and other defaults).</p>}
        <div className="dbx-fields">{t.columns.map(c => {
          const long = isJson(c) || c.udt === 'text' || editing.values[c.name].length > 60
          const set = (v: string) => setEditing(ed => ed && { ...ed, values: { ...ed.values, [c.name]: v }, nulls: { ...ed.nulls, [c.name]: false } })
          return <label key={c.name} className="dbx-field">
            <span>{c.name} <em>{c.udt}{t.pk.includes(c.name) ? ' · key' : ''}</em>
              {c.nullable && <label className="dbx-nullbox"><input type="checkbox" checked={!!editing.nulls[c.name]} onChange={e => setEditing(ed => ed && { ...ed, nulls: { ...ed.nulls, [c.name]: e.target.checked } })} /> NULL</label>}</span>
            {c.udt === 'bool' ? <select value={editing.nulls[c.name] ? '' : editing.values[c.name]} onChange={e => set(e.target.value)}><option value="">—</option><option value="true">true</option><option value="false">false</option></select>
              : long ? <textarea rows={isJson(c) ? 8 : 3} value={editing.nulls[c.name] ? '' : editing.values[c.name]} placeholder={editing.nulls[c.name] ? 'NULL' : ''} onChange={e => set(e.target.value)} spellCheck={false} />
              : <input value={editing.nulls[c.name] ? '' : editing.values[c.name]} placeholder={editing.nulls[c.name] ? 'NULL' : ''} onChange={e => set(e.target.value)} spellCheck={false} />}
          </label>
        })}</div>
        <footer><button className="btn ghost" onClick={() => setEditing(null)}>Cancel</button><button className="btn primary" onClick={save}>{editing.mode === 'add' ? 'Add row' : 'Save changes'}</button></footer>
      </div>
    </div>}
  </section>
}

function SqlView({ onError, onDone }: { onError: (e: string) => void; onDone: () => void }) {
  const [text, setText] = useState('SELECT * FROM app_users ORDER BY id LIMIT 20')
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<{ rows: Record<string, unknown>[]; total: number; ms: number } | null>(null)
  const run = async () => {
    const readOnly = /^\s*(select|with|show|explain|table)\b/i.test(text)
    if (!readOnly && !window.confirm('This query can change or delete data, and SQL changes can’t be undone automatically.\n\nDownload a backup first if you’re not sure. Run it now?')) return
    setBusy(true)
    try { setRes(await post({ op: 'sql', query: text })); if (!readOnly) onDone() } catch (e) { onError((e as Error).message) } finally { setBusy(false) }
  }
  const cols = res?.rows[0] ? Object.keys(res.rows[0]) : []
  return <section className="dbx-panel">
    <div className="dbx-bar"><h2><Play size={18} /> SQL editor</h2></div>
    <textarea className="dbx-sql" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') run() }} spellCheck={false} rows={7} />
    <div className="dbx-sql-bar"><button className="btn primary" onClick={run} disabled={busy}>{busy ? <Loader2 className="spin" size={15} /> : <Play size={15} />} Run</button><span className="dbx-muted">Ctrl + Enter runs it. One statement at a time.</span></div>
    {res && <><p className="dbx-muted">{res.total} {res.total === 1 ? 'row' : 'rows'} in {res.ms} ms{res.total > res.rows.length ? ` (showing the first ${res.rows.length})` : ''}</p>
      {cols.length > 0 && <div className="dbx-grid-wrap"><table className="dbx-grid"><thead><tr>{cols.map(c => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{res.rows.map((r, i) => <tr key={i}>{cols.map(c => <td key={c}>{cell(r[c])}</td>)}</tr>)}</tbody></table></div>}</>}
  </section>
}

function HistoryView({ onError, onDone }: { onError: (e: string) => void; onDone: (t: string) => void }) {
  const [items, setItems] = useState<Change[] | null>(null)
  const load = useCallback(async () => {
    try { setItems((await call<{ history: Change[] }>('/api/admin/db?view=history')).history) } catch (e) { onError((e as Error).message) }
  }, [onError])
  useEffect(() => { load() }, [load])
  const undo = async (c: Change) => {
    if (!window.confirm(`Undo this ${c.op} in ${c.table_name}?`)) return
    try { await post({ op: 'undo', id: c.id }); onDone('Change undone.'); load() } catch (e) { onError((e as Error).message) }
  }
  return <section className="dbx-panel">
    <div className="dbx-bar"><h2><History size={18} /> Change history</h2><button className="btn ghost" onClick={load}><RefreshCw size={15} /> Refresh</button></div>
    <p className="dbx-muted">Every edit, add, delete and SQL change made from this page, newest first, with the row as it was before.</p>
    {!items ? <p className="dbx-muted"><Loader2 className="spin" size={15} /> Loading…</p> : !items.length ? <p className="dbx-muted">No changes yet.</p> :
      <div className="dbx-grid-wrap"><table className="dbx-grid dbx-hist"><thead><tr><th>When</th><th>Who</th><th>Table</th><th>Action</th><th>Row</th><th>Before</th><th>After</th><th /></tr></thead>
        <tbody>{items.map(c => <tr key={c.id} className={c.undone_at ? 'undone' : ''}>
          <td>{when(c.at)}</td><td>{c.actor_name}</td><td>{c.table_name}</td><td><span className={`dbx-op ${c.op}`}>{c.op}</span></td>
          <td>{cell(c.row_key)}</td><td className="cut">{cell(c.before)}</td><td className="cut">{cell(c.after)}</td>
          <td>{c.undone_at ? <span className="dbx-muted">Undone</span> : ['update', 'insert', 'delete'].includes(c.op) && c.row_key ? <button className="btn ghost" onClick={() => undo(c)}><Undo2 size={14} /> Undo</button> : null}</td>
        </tr>)}</tbody></table></div>}
  </section>
}

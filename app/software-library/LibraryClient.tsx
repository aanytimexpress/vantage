'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { PackageSearch } from '@/components/icons/PackageSearch'
import { Search } from '@/components/icons/Search'
import ToolIcon from '@/components/ToolIcon'
import { SoftwareCard, type Card, type Cat } from '@/components/SoftwareBits'
import '../tools/tools.css'
import './software.css'

export type LibraryData = { items: Card[]; total: number; page: number; pages: number; featured: Card[]; popular: Card[]; categories: Cat[]; filters: { os: string[]; licenses: string[]; types: string[] } }
type Query = { q: string; cat: string; os: string; license: string; type: string; sort: string; page: number }
const EMPTY: Query = { q: '', cat: '', os: '', license: '', type: '', sort: 'updated', page: 1 }

// Reads and writes the filters in the address bar, so a filtered view can be bookmarked or shared.
const fromUrl = (cat: string): Query => {
  const u = new URLSearchParams(window.location.search)
  return { q: u.get('q') ?? '', cat, os: u.get('os') ?? '', license: u.get('license') ?? '', type: u.get('type') ?? '', sort: u.get('sort') ?? 'updated', page: Number(u.get('page')) || 1 }
}
const toParams = (q: Query) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(q)) if (v && !(k === 'sort' && v === 'updated') && !(k === 'page' && v === 1)) p.set(k, String(v)); return p }

// Used by /scripts and /extensions. `initial` is the first page read on the server (lib/library-page.ts), so the HTML already lists the software.
export default function SoftwareLibrary({ initial, cat }: { initial?: LibraryData | null; cat: 'scripts' | 'extensions' }) {
  const [query, setQuery] = useState<Query | null>(null)
  const [typed, setTyped] = useState('')
  const [data, setData] = useState<LibraryData | null>(initial ?? null)
  const [error, setError] = useState('')
  const top = useRef<HTMLDivElement>(null)

  const showAll = useRef(false)
  useEffect(() => { const q = fromUrl(cat); showAll.current = new URLSearchParams(window.location.search).has('all'); setQuery(q); setTyped(q.q) }, [cat])
  // While there is only one extension, the Extensions tab opens its store page straight away.
  useEffect(() => {
    if (data && query?.cat === 'extensions' && !query.q && data.total === 1 && data.items[0] && !showAll.current)
      window.location.replace(`/software-library/${data.items[0].slug}`)
  }, [data, query])
  useEffect(() => {
    if (!query) return
    const params = toParams(query)
    const shown = new URLSearchParams(params); shown.delete('cat')
    window.history.replaceState(null, '', `/${cat}${shown.size ? `?${shown}` : ''}`)
    let live = true
    fetch(`/api/software?${params}`).then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error); if (live) { setData(d); setError('') } })
      // The server's list stays when the reload fails (search engines may not call /api/): only an empty page says so.
      .catch(() => { if (live && !(initial && !shown.size)) setError('The library could not be loaded. Refresh the page to try again.') })
    return () => { live = false }
  }, [query, cat])
  // Search as you type, after a short pause.
  useEffect(() => { if (!query || typed === query.q) return; const t = setTimeout(() => setQuery(q => q && { ...q, q: typed, page: 1 }), 300); return () => clearTimeout(t) }, [typed, query])

  const set = (patch: Partial<Query>) => setQuery(q => q && { ...q, page: 1, ...patch })
  const catName = useMemo(() => new Map((data?.categories ?? []).map(c => [c.id, c.name])), [data])
  // Scripts and Extensions are tabs of their own, so being on one of them is not a filter.
  const ownTab = true
  const filtered = !!query && (query.q || (query.cat && !ownTab) || query.os || query.license || query.type)
  const clear = () => { setTyped(''); setQuery({ ...EMPTY, cat }) }
  const total = (data?.categories ?? []).reduce((n, c) => n + (c.count ?? 0), 0)
  const scripts = cat === 'scripts'
  const extensions = cat === 'extensions'
  const goPage = (page: number) => { set({ page }); top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }

  return <main className="home">
    <div className="sl-wrap">
      <header className="sl-head">
        <h1>{scripts ? 'Scripts' : extensions ? 'Extensions' : '\u00a0'}</h1>
        <p>{scripts ? 'Ready-made scripts for Photoshop, Illustrator and other apps. Free to download.' : extensions ? 'Browser extensions you can add to Chrome in one click, from the Chrome Web Store.' : ''}</p>
        {(!data || total > 0 || filtered) && <label className="sl-search"><Search size={19} aria-hidden="true" /><span className="sr-only">Search</span>
          <input type="search" value={typed} onChange={e => setTyped(e.target.value)} placeholder="Search by name, developer or category" autoComplete="off" /></label>}
      </header>

      {(!data || total > 0 || filtered) && <>
      <div className="sl-filters" ref={top} hidden={extensions}>
        {!!(data?.filters.os.length || query?.os) && <select aria-label="Operating system" value={query?.os ?? ''} onChange={e => set({ os: e.target.value })}><option value="">Any system</option>{data?.filters.os.map(o => <option key={o}>{o}</option>)}</select>}
        {!!(data?.filters.licenses.length || query?.license) && <select aria-label="License" value={query?.license ?? ''} onChange={e => set({ license: e.target.value })}><option value="">Any license</option>{data?.filters.licenses.map(o => <option key={o}>{o}</option>)}</select>}
        {!!(data?.filters.types.length || query?.type) && <select aria-label="Software type" value={query?.type ?? ''} onChange={e => set({ type: e.target.value })}><option value="">Any type</option>{data?.filters.types.map(o => <option key={o}>{o}</option>)}</select>}
        <select aria-label="Sort" value={query?.sort ?? 'updated'} onChange={e => set({ sort: e.target.value })}>
          <option value="updated">Recently updated</option><option value="newest">Newest</option><option value="downloads">Most downloaded</option><option value="name">A to Z</option>
        </select>
        {filtered && <button className="sl-clear" onClick={clear}>Clear filters</button>}
        {data && <span className="sl-count">{data.total} {data.total === 1 ? 'result' : 'results'}</span>}
      </div></>}

      {error && <p className="sl-msg" role="alert">{error}</p>}
      {!data && !error && <div className="sl-grid">{Array.from({ length: 8 }, (_, i) => <span key={i} className="skel" style={{ height: 236, borderRadius: 12 }} />)}</div>}

      {data && !filtered && query?.page === 1 && data.featured.length > 0 && <section className="sl-sec"><h2>Featured</h2><div className="sl-grid">{data.featured.map(i => <SoftwareCard key={i.id} item={i} category={catName.get(i.categoryId ?? 0)} />)}</div></section>}
      {data && !filtered && query?.page === 1 && data.popular.length > 2 && <section className="sl-sec"><h2>Most downloaded</h2><div className="sl-grid">{data.popular.map(i => <SoftwareCard key={i.id} item={i} category={catName.get(i.categoryId ?? 0)} />)}</div></section>}

      {data && <section className="sl-sec">
        {!filtered && total > 0 && <h2>{query?.sort === 'downloads' ? 'Most downloaded' : query?.sort === 'newest' ? 'Recently added' : query?.sort === 'name' ? (extensions ? 'All extensions' : 'All software') : 'Recently updated'}</h2>}
        {data.items.length ? <div className="sl-grid">{data.items.map(i => <SoftwareCard key={i.id} item={i} category={catName.get(i.categoryId ?? 0)} />)}</div>
          : <div className="sl-empty"><PackageSearch size={30} aria-hidden="true" /><strong>{extensions && !query?.q ? 'No extensions yet' : scripts && !query?.q ? 'No scripts yet' : filtered ? 'Nothing matches these filters' : 'The library is empty for now'}</strong><span>{extensions && !query?.q ? 'New extensions will show up here soon. Check back later.' : scripts && !query?.q ? 'New scripts will show up here soon. Check back later.' : filtered ? 'Try another search word or clear the filters.' : 'New software is added regularly. Check back soon.'}</span>
            {filtered && <button className="btn ghost" onClick={clear}>Clear filters</button>}</div>}
        {data.pages > 1 && <nav className="sl-pages" aria-label="Pages">
          <button className="btn ghost sm" disabled={data.page <= 1} onClick={() => goPage(data.page - 1)}>Previous</button>
          <span>Page {data.page} of {data.pages}</span>
          <button className="btn ghost sm" disabled={data.page >= data.pages} onClick={() => goPage(data.page + 1)}>Next</button>
        </nav>}
      </section>}
    </div>
  </main>
}

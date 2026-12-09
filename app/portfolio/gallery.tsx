'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

import { PHOTOS, THEMES } from './photos'

export default function Gallery() {
  const [theme, setTheme] = useState('all')
  const [open, setOpen] = useState<number | null>(null)
  const shown = useMemo(() => theme === 'all' ? PHOTOS : PHOTOS.filter(p => p.theme === theme), [theme])
  const count = (id: string) => id === 'all' ? PHOTOS.length : PHOTOS.filter(p => p.theme === id).length

  const step = useCallback((d: number) => setOpen(i => i === null ? i : (i + d + shown.length) % shown.length), [shown.length])
  useEffect(() => {
    if (open === null) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
      else if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
    }
    document.addEventListener('keydown', key)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = '' }
  }, [open, step])

  const photo = open === null ? null : shown[open]
  return <>
    <div className="pf-filters" role="tablist" aria-label="Themes">
      {THEMES.map(t => <button key={t.id} role="tab" aria-selected={theme === t.id} className={theme === t.id ? 'on' : ''} onClick={() => { setTheme(t.id); setOpen(null) }}>
        {t.name}<i>{count(t.id)}</i>
      </button>)}
    </div>
    <ul className="pf-grid">
      {shown.map((p, i) => <li key={p.file}>
        <button onClick={() => setOpen(i)} aria-label={`Open ${p.title}`}>
          <img src={p.thumb} alt={p.title} width={900} height={600} loading={i < 8 ? 'eager' : 'lazy'} decoding="async" />
          <span>{p.title}</span>
        </button>
      </li>)}
    </ul>
    {photo && <div className="pf-box" role="dialog" aria-modal="true" aria-label={photo.title} onClick={() => setOpen(null)}>
      <button className="pf-close" onClick={() => setOpen(null)} aria-label="Close"><X size={22} /></button>
      <button className="pf-nav prev" onClick={e => { e.stopPropagation(); step(-1) }} aria-label="Previous image"><ChevronLeft size={28} /></button>
      <figure onClick={e => e.stopPropagation()}>
        <img key={photo.file} src={photo.full} alt={photo.title} style={{ backgroundImage: `url(${photo.thumb})` }} />
        <figcaption><strong>{photo.title}</strong><span>{open! + 1} / {shown.length}</span></figcaption>
      </figure>
      <button className="pf-nav next" onClick={e => { e.stopPropagation(); step(1) }} aria-label="Next image"><ChevronRight size={28} /></button>
    </div>}
  </>
}

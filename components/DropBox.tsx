'use client'

import { useRef, useState } from 'react'
import { FolderOpen } from '@/components/icons/FolderOpen'
import { Loader2 } from 'lucide-react'
import { UploadCloud } from '@/components/icons/UploadCloud'

// The start screen every file tool shares: a centered name, one big drop box, and a row of settings under it.
export function ToolHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return <header className="tu-head"><h1>{title}</h1>{children}</header>
}

export default function DropBox({ title, button, note, accept, multiple = false, busy, slim = false, locked = false, onFiles, children }: {
  title: string; button: string; note?: string; accept: string; multiple?: boolean; busy?: string; slim?: boolean; locked?: boolean
  onFiles: (files: File[]) => void; children?: React.ReactNode
}) {
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const pick = () => { if (!busy) input.current?.click() }
  // slim: files are already added, so the drop area is a thin strip. locked: work is running or finished.
  return <section className={`tu-box${locked ? ' locked' : ''}`} inert={locked || undefined}>
    {!locked && <div className={`tu-drop${over ? ' over' : ''}${slim ? ' small' : ''}`} onClick={pick} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); if (!busy) onFiles([...e.dataTransfer.files]) }}>
    <span className="tu-icon">{busy ? <Loader2 className="spin" aria-hidden="true" /> : <UploadCloud aria-hidden="true" />}</span>
    <strong>{busy || title}</strong>
    {!busy && <button type="button" className={slim ? 'btn ghost sm' : 'btn primary'} onClick={e => { e.stopPropagation(); pick() }}><FolderOpen size={slim ? 14 : 17} aria-hidden="true" /> {button}</button>}
    {note && !slim && <small>{note}</small>}
    <input ref={input} type="file" accept={accept} multiple={multiple} hidden onClick={e => e.stopPropagation()} onChange={e => { onFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
    </div>}
    {children && <div className="tu-controls">{children}</div>}
  </section>
}

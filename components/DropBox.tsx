'use client'

import { useRef, useState } from 'react'
import { FolderOpen, Loader2, UploadCloud } from 'lucide-react'

// The start screen every file tool shares: a centered name, one big drop box, and a row of settings under it.
export function ToolHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return <header className="tu-head"><h1>{title}</h1>{children}</header>
}

export default function DropBox({ title, button, note, accept, multiple = false, busy, small = false, onFiles, children }: {
  title: string; button: string; note?: string; accept: string; multiple?: boolean; busy?: string; small?: boolean
  onFiles: (files: File[]) => void; children?: React.ReactNode
}) {
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const pick = () => { if (!busy) input.current?.click() }
  const drop = <div className={`tu-drop${over ? ' over' : ''}${small ? ' small' : ''}`} onClick={pick} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); if (!busy) onFiles([...e.dataTransfer.files]) }}>
    <span className="tu-icon">{busy ? <Loader2 className="spin" aria-hidden="true" /> : <UploadCloud aria-hidden="true" />}</span>
    <strong>{busy || title}</strong>
    {!busy && <button type="button" className={small ? 'btn ghost sm' : 'btn primary'} onClick={e => { e.stopPropagation(); pick() }}><FolderOpen size={small ? 14 : 17} aria-hidden="true" /> {button}</button>}
    {note && !small && <small>{note}</small>}
    <input ref={input} type="file" accept={accept} multiple={multiple} hidden onClick={e => e.stopPropagation()} onChange={e => { onFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
  </div>
  return small ? drop : <section className="tu-box">{drop}{children && <div className="tu-controls">{children}</div>}</section>
}

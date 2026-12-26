'use client'

import { useEffect, useRef, useState } from 'react'
import { PlayCircle } from '@/components/icons/PlayCircle'
import { X } from '@/components/icons/X'

// Opens the tool's walkthrough video as soon as the page opens. Skip (or Esc, or a click outside)
// closes it. After it was skipped or watched once, it no longer opens by itself for that tool,
// and the "Watch the video" button opens it again any time.
const KEY = (id: string) => `tool-video-seen:${id}`
const seen = (id: string) => { try { return localStorage.getItem(KEY(id)) === '1' } catch { return false } }
const remember = (id: string) => { try { localStorage.setItem(KEY(id), '1') } catch {} }

export default function ToolVideoIntro({ id }: { id: string }) {
  const [open, setOpen] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const skip = useRef<HTMLButtonElement>(null)

  useEffect(() => { if (!seen(id)) setOpen(true) }, [id])
  useEffect(() => {
    if (!open) return
    skip.current?.focus()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => { video.current?.pause(); remember(id); setOpen(false) }

  return <>
    <button className="tvi-reopen" lang="bn" onClick={() => setOpen(true)}><PlayCircle size={16} aria-hidden="true" /> ভিডিও গাইড</button>
    {open && <div className="tvi-back" onMouseDown={close}>
      <div className="tvi-box" role="dialog" aria-modal="true" aria-label="ভিডিওতে দেখুন: কিভাবে কাজ করে" lang="bn" onMouseDown={e => e.stopPropagation()}>
        <div className="tvi-head">
          <strong>ভিডিওতে দেখুন: কিভাবে কাজ করে</strong>
          <button ref={skip} className="tvi-skip" onClick={close}>Skip <X size={15} aria-hidden="true" /></button>
        </div>
        <video ref={video} autoPlay muted playsInline controls poster={`/videos/tools/${id}.jpg`} onEnded={close} width={1280} height={720}>
          <source src={`/videos/tools/${id}.mp4`} type="video/mp4" />
        </video>
      </div>
    </div>}
  </>
}

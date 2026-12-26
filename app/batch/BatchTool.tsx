'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Clock3 } from '@/components/icons/Clock3'
import { Lock } from '@/components/icons/Lock'
import { LogIn } from '@/components/icons/LogIn'
import { Send } from '@/components/icons/Send'
import { X } from '@/components/icons/X'
import BatchGate, { type GateState } from './BatchGate'
import TemplateCsvTool from './TemplateCsvTool'

// The tool for everyone. Without access it is shown but locked: a clear layer over it catches every
// click and dropped folder and opens the request card instead.
export default function BatchTool({ locked, gate }: { locked: boolean; gate: GateState }) {
  const [dark, setDark] = useState(true)
  const [state, setState] = useState(gate)
  const [open, setOpen] = useState(false)

  // The tool's styles have a light and a dark set; follow the site's theme toggle.
  useEffect(() => {
    const root = document.documentElement
    const read = () => setDark(root.dataset.theme !== 'light')
    read()
    const watch = new MutationObserver(read)
    watch.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    return () => watch.disconnect()
  }, [])
  useEffect(() => {
    if (!open) return
    const esc = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [open])

  const ask = () => { if (state.access !== 'pending') setOpen(true) }
  const pending = state.signedIn && state.access === 'pending'

  return <div className={`batch-tool${locked ? ' is-locked' : ''}`} data-theme={dark ? 'dark' : undefined}>
    {locked && <div className="batch-lockbar" role="status">
      {pending ? <Clock3 size={17} aria-hidden="true" /> : <Lock size={17} aria-hidden="true" />}
      <span>{!state.signedIn ? <><strong>Preview only.</strong> Sign in and request access to use Batch.</>
        : pending ? <><strong>Request sent.</strong> You can use Batch as soon as it is approved.</>
        : state.access === 'rejected' ? <><strong>Preview only.</strong> Your last request was not approved; you can send a new one.</>
        : <><strong>Preview only.</strong> Request access to use Batch.</>}</span>
      {!state.signedIn ? <Link className="btn primary" href="/login?next=%2Fbatch"><LogIn size={15} aria-hidden="true" /> Sign in</Link>
        : !pending && <button className="btn primary" onClick={ask}><Send size={15} aria-hidden="true" /> Request access</button>}
    </div>}

    <div className="batch-stage">
      <div inert={locked || undefined} aria-hidden={locked || undefined}><TemplateCsvTool /></div>
      {locked && <div className="batch-shield" title={pending ? 'Waiting for approval' : 'Request access to use Batch'}
        onClick={() => state.signedIn ? ask() : (window.location.href = '/login?next=%2Fbatch')}
        onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (state.signedIn) ask() }} />}
    </div>

    {open && <div className="batch-modal" role="dialog" aria-modal="true" aria-label="Request access" onClick={() => setOpen(false)}>
      <div className="batch-modal-box" onClick={e => e.stopPropagation()}>
        <button className="batch-modal-x" onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button>
        <BatchGate initial={state} onChange={next => { setState(next); if (next.access === 'pending') setTimeout(() => setOpen(false), 1600) }} />
      </div>
    </div>}
  </div>
}

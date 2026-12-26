'use client'

import { Check } from '@/components/icons/Check'
import { X } from '@/components/icons/X'
import { ANNOUNCE } from '@/lib/messages/notice'

// The ALPHA 12 launch popup (card C): small card in the middle of the page, orange "2 GB" strip on the left,
// three ticked lines and a dark button on the right.
export default function MessagesNotice({ onClose }: { onClose: () => void }) {
  return <div className="mn-back" onClick={onClose} role="presentation">
    <div className="mn-card" role="dialog" aria-modal="true" aria-labelledby="mn-title" lang="bn" onClick={e => e.stopPropagation()}>
      <div className="mn-side" aria-hidden="true">
        <img src="/logo-112.webp" alt="" width={56} height={56} />
        <b>{ANNOUNCE.gb}</b><strong>{ANNOUNCE.gbUnit}</strong><span>{ANNOUNCE.gbText}</span>
      </div>
      <div className="mn-body">
        <button className="mn-x" onClick={onClose} aria-label="বন্ধ করুন"><X size={18} /></button>
        <h2 id="mn-title">{ANNOUNCE.title}</h2>
        <p className="mn-sub">{ANNOUNCE.sub}</p>
        <p className="mn-sr">{ANNOUNCE.gb} {ANNOUNCE.gbUnit} {ANNOUNCE.gbText}</p>
        <ul>{ANNOUNCE.points.map(p => <li key={p}><Check size={17} strokeWidth={2.6} />{p}</li>)}</ul>
        {/* a plain link (full page load) on purpose: see components/AdSenseScript.tsx */}
        <a className="mn-ok" href="/messages" onClick={onClose}>{ANNOUNCE.linkText}</a>
        <button className="mn-later" onClick={onClose}>{ANNOUNCE.later}</button>
      </div>
    </div>
  </div>
}

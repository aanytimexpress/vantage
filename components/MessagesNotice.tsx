'use client'

import { Lock, MessagesSquare, ShieldCheck, Smile, Users, X, Zap } from 'lucide-react'
import { ANNOUNCE } from '@/lib/messages/notice'

const ICONS = { shield: ShieldCheck, lock: Lock, users: Users, chat: MessagesSquare, smile: Smile }

// The Messages launch popup (design 1): light card, orange 2 GB tile, feature tiles, dark button.
export default function MessagesNotice({ onClose }: { onClose: () => void }) {
  return <div className="mn-back" onClick={onClose} role="presentation">
    <div className="mn-card" role="dialog" aria-modal="true" aria-labelledby="mn-title" lang="bn" onClick={e => e.stopPropagation()}>
      <button className="mn-x" onClick={onClose} aria-label="বন্ধ করুন"><X size={18} /></button>
      <div className="mn-top"><img src="/logo.png" alt="" width={48} height={48} /><span>{ANNOUNCE.badge}</span></div>
      <h2 id="mn-title">{ANNOUNCE.title}</h2>
      <p className="mn-intro">{ANNOUNCE.intro}</p>
      <div className="mn-hero"><i><Zap size={26} /></i><div><strong>{ANNOUNCE.hero.title}</strong><span>{ANNOUNCE.hero.text}</span></div></div>
      <div className="mn-grid">
        {ANNOUNCE.tiles.map(t => { const I = ICONS[t.icon as keyof typeof ICONS]; return <div key={t.title} className="mn-tile">
          <i style={{ color: t.color, background: `color-mix(in srgb, ${t.color} 14%, #fff)` }}><I size={20} /></i>
          <strong>{t.title}</strong><span>{t.text}</span>
        </div> })}
      </div>
      <p className="mn-pin">{ANNOUNCE.pin}</p>
      {/* a plain link (full page load) on purpose: see components/AdSenseScript.tsx */}
      <a className="mn-ok" href="/messages" onClick={onClose}>{ANNOUNCE.linkText}</a>
      <button className="mn-later" onClick={onClose}>{ANNOUNCE.later}</button>
    </div>
  </div>
}

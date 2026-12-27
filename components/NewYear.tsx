'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { PartyPopper } from '@/components/icons/PartyPopper'
import { X } from '@/components/icons/X'
import './newyear.css'

// New Year 2027 greeting on the home page. Plays on every visit and refresh of the home page while
// the season lasts: fireworks and confetti, a big 2027, and the visitor's first name when they are
// signed in ("Happy New Year 2027, Shahadat Hossain"). Click, Esc or the close button ends it early; it ends
// by itself after a few seconds. Visitors who prefer less motion get the greeting without particles.
export const NEW_YEAR = 2027
const SEASON_ENDS = Date.UTC(2027, 1, 1) // shown until the end of January 2027
export const inSeason = () => Date.now() < SEASON_ENDS

const COLORS = ['#ffd166', '#ff6b9a', '#7c8cff', '#4ade80', '#38bdf8', '#f472b6', '#fbbf24', '#ffffff']
const PLAY_MS = 6500

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; trail: boolean }
type Rocket = { x: number; y: number; vy: number; tx: number; ty: number; color: string }
type Flake = { x: number; y: number; vx: number; vy: number; r: number; rot: number; vr: number; color: string; w: number; h: number }

// Fireworks leave fading trails on one canvas; confetti is redrawn clean on a second one.
function runFireworks(canvas: HTMLCanvasElement, paper: HTMLCanvasElement, until: () => boolean) {
  const ctx = canvas.getContext('2d'), pctx = paper.getContext('2d')
  if (!ctx || !pctx) return () => {}
  let w = 0, h = 0
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const size = () => {
    w = canvas.clientWidth; h = canvas.clientHeight
    for (const [c, x] of [[canvas, ctx], [paper, pctx]] as const) { c.width = w * dpr; c.height = h * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0) }
  }
  size()
  window.addEventListener('resize', size)

  const sparks: Spark[] = [], rockets: Rocket[] = [], flakes: Flake[] = []
  const pick = () => COLORS[Math.floor(Math.random() * COLORS.length)]
  const burst = (x: number, y: number, color: string) => {
    const n = 70 + Math.floor(Math.random() * 40)
    const ring = Math.random() < 0.35
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.08
      const s = ring ? 4.2 : 1 + Math.random() * 4.5
      sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 55 + Math.random() * 35, color: Math.random() < 0.18 ? '#ffffff' : color, size: 1.4 + Math.random() * 1.6, trail: true })
    }
  }
  const launch = () => {
    const tx = w * (0.15 + Math.random() * 0.7), ty = h * (0.12 + Math.random() * 0.33)
    rockets.push({ x: tx + (Math.random() - 0.5) * 80, y: h + 10, vy: -(9 + Math.random() * 3), tx, ty, color: pick() })
  }
  for (let i = 0; i < 160; i++) flakes.push({ x: Math.random() * w, y: -Math.random() * h * 1.2, vx: (Math.random() - 0.5) * 1.2, vy: 1.6 + Math.random() * 2.6, r: 0, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.25, color: pick(), w: 6 + Math.random() * 6, h: 3 + Math.random() * 4 })

  // Two opening bursts so something is on screen at once.
  burst(w * 0.25, h * 0.28, pick()); burst(w * 0.75, h * 0.24, pick())
  let frame = 0, raf = 0, last = 0
  const tick = (t: number) => {
    raf = requestAnimationFrame(tick)
    if (t - last < 14) return // about 60 fps at most
    last = t; frame++
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = 'rgba(0,0,0,0.22)'
    ctx.fillRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'lighter'
    if (until() && frame % 26 === 0) launch()
    if (until() && frame % 61 === 0) launch()

    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i]
      r.y += r.vy; r.vy *= 0.985; r.x += (r.tx - r.x) * 0.02
      ctx.fillStyle = r.color
      ctx.beginPath(); ctx.arc(r.x, r.y, 2.2, 0, Math.PI * 2); ctx.fill()
      if (r.y <= r.ty || r.vy > -1.5) { burst(r.x, r.y, r.color); rockets.splice(i, 1) }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.life++; s.vx *= 0.985; s.vy = s.vy * 0.985 + 0.055; s.x += s.vx; s.y += s.vy
      const k = 1 - s.life / s.max
      if (k <= 0) { sparks.splice(i, 1); continue }
      ctx.globalAlpha = k
      ctx.fillStyle = s.color
      ctx.beginPath(); ctx.arc(s.x, s.y, s.size * (0.6 + k * 0.6), 0, Math.PI * 2); ctx.fill()
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    pctx.clearRect(0, 0, w, h)
    for (const f of flakes) {
      f.x += f.vx + Math.sin((frame + f.rot * 40) / 30) * 0.4; f.y += f.vy; f.rot += f.vr
      if (f.y > h + 20) { if (!until()) continue; f.y = -10; f.x = Math.random() * w }
      pctx.save(); pctx.translate(f.x, f.y); pctx.rotate(f.rot)
      pctx.fillStyle = f.color; pctx.globalAlpha = 0.9
      pctx.fillRect(-f.w / 2, -f.h / 2, f.w, f.h * Math.abs(Math.cos(f.rot * 1.7)) + 0.6)
      pctx.restore()
    }
  }
  raf = requestAnimationFrame(tick)
  return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', size) }
}

export default function NewYearGreeting() {
  const [show, setShow] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [name, setName] = useState<string | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const paper = useRef<HTMLCanvasElement>(null)
  const playing = useRef(true)

  const close = useCallback(() => {
    playing.current = false
    setLeaving(true)
    setTimeout(() => setShow(false), 650)
  }, [])

  // Wait briefly for the account so the name is there from the first frame.
  useEffect(() => {
    if (!inSeason()) return
    let done = false
    const start = (n: string | null) => { if (done) return; done = true; setName(n); setShow(true) }
    fetch('/api/auth/me').then(r => r.json()).then(d => start(d.user?.name ? String(d.user.name).trim().replace(/\s+/g, ' ') : null)).catch(() => start(null))
    const fallback = setTimeout(() => start(null), 900)
    const replay = () => { playing.current = true; setLeaving(false); setShow(false); requestAnimationFrame(() => setShow(true)) }
    window.addEventListener('newyear-replay', replay)
    return () => { clearTimeout(fallback); window.removeEventListener('newyear-replay', replay) }
  }, [])

  useEffect(() => {
    if (!show) return
    playing.current = true
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const stop = canvas.current && paper.current && !calm ? runFireworks(canvas.current, paper.current, () => playing.current) : () => {}
    const timer = setTimeout(close, calm ? 3500 : PLAY_MS)
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('keydown', esc)
    const lock = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { stop(); clearTimeout(timer); document.removeEventListener('keydown', esc); document.body.style.overflow = lock }
  }, [show, close])

  if (!show) return null
  const digits = String(NEW_YEAR).split('')
  return <div className={`ny${leaving ? ' ny-out' : ''}`} role="dialog" aria-modal="true" aria-label={`Happy New Year ${NEW_YEAR}${name ? `, ${name}` : ''}`} onClick={close}>
    <canvas ref={canvas} className="ny-canvas" aria-hidden="true" />
    <canvas ref={paper} className="ny-canvas" aria-hidden="true" />
    <div className="ny-glow" aria-hidden="true" />
    <div className="ny-card">
      <p className="ny-kicker"><PartyPopper size={18} aria-hidden="true" /> Happy New Year</p>
      <h2 className="ny-year" aria-hidden="true">{digits.map((d, i) => <span key={i} style={{ animationDelay: `${0.25 + i * 0.12}s` }}>{d}</span>)}</h2>
      <p className="ny-name">{name ? <>Happy New Year {NEW_YEAR}, <b>{name}</b>!</> : <>Happy New Year {NEW_YEAR} from <b>BAPPI</b>!</>}</p>
      <p className="ny-sub">{name ? 'Thanks for being with us. Wishing you a bright, creative year ahead ✨' : 'Wishing you a bright, creative year ahead ✨'}</p>
      <span className="ny-hint">Click anywhere to continue</span>
    </div>
    <button className="ny-x" onClick={e => { e.stopPropagation(); close() }} aria-label="Close"><X size={20} /></button>
  </div>
}

// A small festive pill for the hero; clicking it plays the greeting again.
export function NewYearPill() {
  const [on, setOn] = useState(false)
  useEffect(() => setOn(inSeason()), [])
  if (!on) return null
  return <button className="ny-pill" onClick={() => window.dispatchEvent(new Event('newyear-replay'))}>
    <PartyPopper size={15} aria-hidden="true" /> Happy New Year {NEW_YEAR} <span aria-hidden="true">✨</span>
  </button>
}

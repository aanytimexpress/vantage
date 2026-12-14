'use client'

import { useState } from 'react'

// Light, dependency-free charts for the dashboards. Drawn in SVG; colours come from the site's CSS variables,
// so they follow the dark and light themes.

export type Line = { key: string; label: string; color: string; values: number[] }
const short = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
export const fmt = (n: number) => n >= 10000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k` : n.toLocaleString('en-US')

// Area chart with one or more lines over days. Hover (or tap) a day to see its numbers.
export function AreaChart({ days, lines, height = 220 }: { days: string[]; lines: Line[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 600, H = 200, n = days.length
  const max = Math.max(1, ...lines.flatMap(l => l.values))
  const nice = Math.pow(10, Math.floor(Math.log10(max))), top = Math.ceil(max / nice) * nice
  const x = (i: number) => n <= 1 ? W / 2 : (i / (n - 1)) * W
  const y = (v: number) => H - (v / top) * (H - 12)
  const path = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const tick = Math.max(1, Math.ceil(n / 7))
  return <div className="ch-area" style={{ height }}>
    <div className="ch-y">{[top, top / 2, 0].map(v => <span key={v}>{fmt(Math.round(v))}</span>)}</div>
    <div className="ch-plot" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>{lines.map(l => <linearGradient key={l.key} id={`g-${l.key}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={l.color} stopOpacity=".28" /><stop offset="100%" stopColor={l.color} stopOpacity="0" /></linearGradient>)}</defs>
        {[0.5, 1].map(f => <line key={f} x1="0" x2={W} y1={y(top * f)} y2={y(top * f)} className="ch-grid" />)}
        {lines.map(l => <g key={l.key}>
          {n > 1 && <path d={`${path(l.values)} L${W},${H} L0,${H} Z`} fill={`url(#g-${l.key})`} />}
          <path d={path(l.values)} fill="none" stroke={l.color} strokeWidth="2.2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        </g>)}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1="0" y2={H} className="ch-cursor" />}
      </svg>
      <div className="ch-hit">{days.map((d, i) => <span key={d} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />)}</div>
      {hover !== null && <div className="ch-tip" style={{ left: `${(x(hover) / W) * 100}%` }}>
        <strong>{short(days[hover])}</strong>
        {lines.map(l => <span key={l.key}><i style={{ background: l.color }} />{l.label}<b>{fmt(l.values[hover] ?? 0)}</b></span>)}
      </div>}
      <div className="ch-x">{days.map((d, i) => <span key={d} style={{ left: `${(x(i) / W) * 100}%` }}>{i % tick === 0 || i === n - 1 ? short(d) : ''}</span>)}</div>
    </div>
  </div>
}

// Horizontal bars for a ranked list (tools, pages).
export function Bars({ rows, color = 'var(--blurple)' }: { rows: { label: string; value: number; sub?: string; icon?: React.ReactNode }[]; color?: string }) {
  const max = Math.max(1, ...rows.map(r => r.value))
  return <ul className="ch-bars">{rows.map(r => <li key={r.label}>
    <div className="ch-bars-top"><span>{r.icon}{r.label}</span><b>{fmt(r.value)}{r.sub && <em>{r.sub}</em>}</b></div>
    <div className="ch-bars-track"><i style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: color }} /></div>
  </li>)}</ul>
}

// A tiny trend line for stat cards.
export function Spark({ values, color = 'var(--blurple)' }: { values: number[]; color?: string }) {
  if (values.length < 2) return null
  const max = Math.max(1, ...values), W = 100, H = 28
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * W).toFixed(1)},${(H - (v / max) * (H - 3) - 1).toFixed(1)}`).join(' ')
  return <svg className="ch-spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true"><path d={d} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>
}

// Ring showing a share (for example tool success rate).
export function Ring({ value, total, color = 'var(--green)', label }: { value: number; total: number; color?: string; label: string }) {
  const pct = total ? Math.round((value / total) * 100) : 0, r = 30, c = 2 * Math.PI * r
  return <div className="ch-ring" role="img" aria-label={`${label}: ${pct}%`}>
    <svg viewBox="0 0 80 80"><circle cx="40" cy="40" r={r} className="ch-ring-bg" /><circle cx="40" cy="40" r={r} stroke={color} strokeDasharray={`${(pct / 100) * c} ${c}`} transform="rotate(-90 40 40)" /></svg>
    <div><strong>{total ? `${pct}%` : '—'}</strong><span>{label}</span></div>
  </div>
}

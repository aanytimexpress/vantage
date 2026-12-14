'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { Bell, Clock3, FileStack, History, LayoutDashboard, Loader2, MousePointerClick, Sparkles, Trophy, UserRound, Wrench } from 'lucide-react'
import { Face } from '@/components/LiveUsers'
import { AreaChart, Bars, fmt } from '@/components/admin/Charts'
import type { Activity } from '@/components/admin/UserPanel'
import { ago, useAgo, usePoll } from '@/components/admin/live'
import ProfilePage from '../profile/page'
import MyHoursPage from '../my-hours/page'

type Data = Activity & { leaderboard: { id: number; name: string; avatarUrl: string | null; actions: number; favTool: string | null; you: boolean }[]; rank: number | null; ranked: number }
type Tab = 'overview' | 'hours' | 'profile'
const TABS: [Tab, string, React.ReactNode][] = [['overview', 'Overview', <LayoutDashboard key="i" size={15} />], ['hours', 'My hours', <Clock3 key="i" size={15} />], ['profile', 'Profile', <UserRound key="i" size={15} />]]

// Your own dashboard in one page: what you did on the site, the community leaderboard, your hours and your profile.
export default function DashboardPage() {
  const [tab, setTab] = useState<Tab>('overview')
  useEffect(() => {
    const read = () => { const h = window.location.hash.slice(1) as Tab; setTab(TABS.some(t => t[0] === h) ? h : 'overview') }
    read(); window.addEventListener('hashchange', read); return () => window.removeEventListener('hashchange', read)
  }, [])
  const go = useCallback((t: Tab) => { window.location.hash = t === 'overview' ? '' : t; setTab(t) }, [])

  return <main className="home">
    <div className="home-wrap">
      <nav className="lv-seg dash-tabs" aria-label="Dashboard sections">{TABS.map(([key, label, icon]) => <button key={key} className={tab === key ? 'on' : ''} onClick={() => go(key)} aria-current={tab === key ? 'page' : undefined}>{icon} {label}</button>)}</nav>
      {tab === 'overview' && <Overview />}
      {tab === 'hours' && <div className="dash-embed"><MyHoursPage /></div>}
      {tab === 'profile' && <div className="dash-embed"><ProfilePage /></div>}
    </div>
  </main>
}

function Overview() {
  const { data, error, at, live } = usePoll<Data>('/api/me/dashboard', 10000)
  const updated = useAgo(at)
  if (error && !data) return <p className="lv-err">{error}</p>
  if (!data) return <p className="lv-empty" style={{ marginTop: 20 }}><Loader2 className="spin" size={16} /> Loading your dashboard…</p>
  const u = data.user, t = data.totals
  const month = data.series.reduce((n, d) => ({ runs: n.runs + d.runs, ai: n.ai + d.ai, views: n.views + d.views }), { runs: 0, ai: 0, views: 0 })
  const kpis: [string, number, string, React.ReactNode, string][] = [
    ['Tool runs', t.runs, `${month.runs} in the last 30 days`, <MousePointerClick key="i" size={15} />, 'var(--green)'],
    ['Files processed', t.items, 'images, templates and more', <FileStack key="i" size={15} />, '#38bdf8'],
    ['AI metadata', t.ai, `${month.ai} in the last 30 days`, <Sparkles key="i" size={15} />, '#a855f7'],
    ['Tools used', t.tools, 'different tools', <Wrench key="i" size={15} />, 'var(--blurple)'],
  ]
  return <>
    <section className="lv-head" style={{ marginTop: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        {u && <Face name={u.name} avatarUrl={u.avatarUrl} size={54} />}
        <div><h1>Hi, {u?.name.split(' ')[0] ?? 'there'}</h1><p>Member since {u?.createdAt ? new Date(u.createdAt).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : '—'}{data.rank ? ` · #${data.rank} of ${data.ranked} most active this month` : ''}</p></div>
      </div>
      <div className="lv-tools">
        <span className={`lv-live${live && !error ? '' : ' off'}`}><i />{live && !error ? `Live · ${updated}` : 'Paused'}</span>
        <Link className="lv-btn" href="/tools/adobe-stock-metadata-generator"><History size={15} /> Metadata history</Link>
        <Link className="lv-btn" href="/notifications"><Bell size={15} /> Notifications</Link>
      </div>
    </section>
    <section className="lv-kpis">{kpis.map(([label, value, sub, icon, color]) => <div key={label} className="lv-kpi" style={{ ['--kc' as string]: color }}><span>{icon}{label}</span><strong>{fmt(value)}</strong><em>{sub}</em></div>)}</section>
    <div className="lv-grid">
      <section className="lv-card">
        <h2>Your last 30 days</h2>
        <AreaChart days={data.series.map(s => s.day)} lines={[
          { key: 'runs', label: 'Tool runs', color: 'var(--green)', values: data.series.map(s => s.runs) },
          { key: 'ai', label: 'AI metadata', color: '#a855f7', values: data.series.map(s => s.ai) },
          { key: 'views', label: 'Pages visited', color: 'var(--blurple)', values: data.series.map(s => s.views) },
        ]} />
      </section>
      <section className="lv-card">
        <h2><Trophy size={16} /> Most active this month</h2>
        {data.leaderboard.length ? <table className="lv-table"><tbody>{data.leaderboard.map((p, i) => <tr key={p.id} style={p.you ? { background: 'var(--blurple-soft)' } : undefined}>
          <td style={{ width: 36 }}><span className={`lv-rank r${i + 1}`}>{i + 1}</span></td>
          <td><span className="lv-who"><Face name={p.name} avatarUrl={p.avatarUrl} size={24} />{p.you ? `${p.name} (you)` : p.name}</span></td>
          <td className="n">{fmt(p.actions)}</td>
        </tr>)}</tbody></table> : <p className="lv-empty">Be the first on the board: use any tool.</p>}
        {data.rank && data.rank > 10 && <p className="lv-empty" style={{ marginTop: 10 }}>You are #{data.rank}. Keep going!</p>}
      </section>
    </div>
    <div className="lv-grid even">
      <section className="lv-card">
        <h2><Wrench size={16} /> Tools you use</h2>
        {data.perTool.length ? <Bars rows={data.perTool.map(r => ({ label: r.name, value: r.opens, sub: `${r.runs} runs${r.last ? ` · ${ago(r.last)}` : ''}` }))} /> : <p className="lv-empty">You haven’t used a tool yet. <Link href="/tools">Browse the tools</Link></p>}
      </section>
      <section className="lv-card">
        <h2>Recent activity</h2>
        {data.recent.length ? <ul className="lv-feed">{data.recent.map((r, i) => <li key={i}><span className="dot" style={{ ['--fc' as string]: r.kind === 'fail' ? 'var(--red)' : r.kind === 'ai' ? '#a855f7' : 'var(--green)' }}>{r.kind === 'ai' ? <Sparkles size={14} /> : <Wrench size={14} />}</span><span>{r.text}</span><time>{ago(r.at)}</time></li>)}</ul> : <p className="lv-empty">Nothing yet.</p>}
      </section>
    </div>
  </>
}

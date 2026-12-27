'use client'

import Link from 'next/link'
import { useCallback, useMemo, useRef, useState } from 'react'
import { AlertTriangle } from '@/components/icons/AlertTriangle'
import { Bot } from '@/components/icons/Bot'
import { CheckCircle2 } from '@/components/icons/CheckCircle2'
import { Crown } from '@/components/icons/Crown'
import { Database } from '@/components/icons/Database'
import { Download } from '@/components/icons/Download'
import { Eye } from '@/components/icons/Eye'
import { FileDown } from '@/components/icons/FileDown'
import { KeyRound } from '@/components/icons/KeyRound'
import { Loader2 } from 'lucide-react'
import { MousePointerClick } from '@/components/icons/MousePointerClick'
import { Package } from '@/components/icons/Package'
import { Sparkles } from '@/components/icons/Sparkles'
import { UserPlus } from '@/components/icons/UserPlus'
import { Users } from '@/components/icons/Users'
import { Wrench } from '@/components/icons/Wrench'
import { XCircle } from '@/components/icons/XCircle'
import { Face } from '@/components/LiveUsers'
import { AreaChart, Bars, fmt, Ring, Spark } from './Charts'
import UserPanel from './UserPanel'
import { ago, downloadCsv, useAgo, usePoll } from './live'

type DayPoint = { day: string; views: number; visitors: number; opens: number; runs: number; fails: number; ai: number }
type ToolRow = { id: string; name: string; opens: number; runs: number; fails: number; items: number; people: number }
type UserRow = { id: number; name: string; avatarUrl: string | null; role: string; actions: number; toolRuns: number; ai: number; views: number; favTool: string | null; lastActive: string | null }
type Feed = { at: string; kind: 'tool' | 'ai' | 'signup' | 'download' | 'sale' | 'admin'; who: string; text: string; userId?: number | null }
type Live = {
  days: number; updatedAt: string
  today: { views: number; visitors: number; opens: number; runs: number; fails: number; ai: number; signups: number; accounts: number; active30: number } | null
  series: DayPoint[]; tools: ToolRow[]; users: UserRow[]; feed: Feed[]
  sales: { count: number; amount: number; total: number } | null
  downloads: { count: number; total: number } | null
  health: { aiConnected: boolean; backupKey: boolean; lastScan: string | null; failing: { tool: string; fails: number; tries: number }[] } | null
  online: { users: { id: number; name: string; avatarUrl: string | null; page: string | null }[]; guests: number }
}
const RANGES: [number, string][] = [[1, 'Today'], [7, '7 days'], [30, '30 days'], [90, '90 days'], [365, '12 months']]
const LINES = [
  { key: 'views', label: 'Page views', color: 'var(--blurple)' },
  { key: 'visitors', label: 'Visitors', color: '#38bdf8' },
  { key: 'runs', label: 'Tool runs', color: 'var(--green)' },
  { key: 'ai', label: 'AI metadata', color: '#a855f7' },
  { key: 'fails', label: 'Tool errors', color: 'var(--red)' },
] as const
const FEED_ICON: Record<Feed['kind'], [React.ReactNode, string]> = {
  tool: [<Wrench key="i" size={15} />, 'var(--blurple)'], ai: [<Sparkles key="i" size={15} />, '#a855f7'], signup: [<UserPlus key="i" size={15} />, 'var(--green)'],
  download: [<Download key="i" size={15} />, '#38bdf8'], sale: [<Crown key="i" size={15} />, 'var(--yellow)'], admin: [<KeyRound key="i" size={15} />, 'var(--muted)'],
}

// The admin Overview: live numbers, charts, top tools and people, what is happening now, and health checks.
export default function LiveDashboard({ name, isSuper }: { name: string; isSuper: boolean }) {
  const [days, setDays] = useState(7)
  const [shown, setShown] = useState<Record<string, boolean>>({ views: true, visitors: true, runs: true, ai: true, fails: false })
  const [person, setPerson] = useState<number | null>(null)
  const closePerson = useCallback(() => setPerson(null), [])
  const { data, error, at, live } = usePoll<Live>(`/api/admin/live?days=${days}`, 10000)
  const updated = useAgo(at)
  const seen = useRef(new Set<string>())
  const fresh = useMemo(() => {
    const keys = new Set((data?.feed ?? []).map(f => f.at + f.text))
    const out = new Set([...keys].filter(k => seen.current.size && !seen.current.has(k)))
    seen.current = keys
    return out
  }, [data])

  const s = data?.series ?? []
  const sum = (k: keyof DayPoint) => s.reduce((n, p) => n + (p[k] as number), 0)
  const t = data?.today
  const kpis: [string, number, string, React.ReactNode, string, number[]][] = days === 1 && t ? [
    ['Page views', t.views, 'today', <Eye key="i" size={15} />, 'var(--blurple)', []],
    ['Visitors', t.visitors, 'different people today', <Users key="i" size={15} />, '#38bdf8', []],
    ['Tool runs', t.runs, `${t.opens} opens · ${t.fails} errors`, <MousePointerClick key="i" size={15} />, 'var(--green)', []],
    ['AI metadata', t.ai, 'templates today', <Sparkles key="i" size={15} />, '#a855f7', []],
    ['New accounts', t.signups, `${t.accounts} in total`, <UserPlus key="i" size={15} />, 'var(--yellow)', []],
  ] : [
    ['Page views', sum('views'), `${fmt(t?.views ?? 0)} today`, <Eye key="i" size={15} />, 'var(--blurple)', s.map(p => p.views)],
    ['Visitors', sum('visitors'), `${fmt(t?.visitors ?? 0)} today`, <Users key="i" size={15} />, '#38bdf8', s.map(p => p.visitors)],
    ['Tool runs', sum('runs'), `${fmt(t?.runs ?? 0)} today · ${fmt(sum('fails'))} errors`, <MousePointerClick key="i" size={15} />, 'var(--green)', s.map(p => p.runs)],
    ['AI metadata', sum('ai'), `${fmt(t?.ai ?? 0)} today`, <Sparkles key="i" size={15} />, '#a855f7', s.map(p => p.ai)],
    ['Accounts', t?.accounts ?? 0, `${t?.active30 ?? 0} active in 30 days · ${t?.signups ?? 0} new today`, <UserPlus key="i" size={15} />, 'var(--yellow)', []],
  ]
  const runs = (data?.tools ?? []).reduce((n, r) => n + r.runs, 0), fails = (data?.tools ?? []).reduce((n, r) => n + r.fails, 0)

  const exportCsv = () => {
    if (!data) return
    downloadCsv(`bappi-dashboard-${days}d.csv`, ['Day', 'Page views', 'Visitors', 'Tool opens', 'Tool runs', 'Tool errors', 'AI metadata'], data.series.map(p => [p.day, p.views, p.visitors, p.opens, p.runs, p.fails, p.ai]))
  }
  const exportUsers = () => { if (data) downloadCsv(`bappi-top-users-${days}d.csv`, ['Name', 'Actions', 'Tool runs', 'AI metadata', 'Page views', 'Favourite tool', 'Last active'], data.users.map(u => [u.name, u.actions, u.toolRuns, u.ai, u.views, u.favTool, u.lastActive])) }

  return <>
    <section className="lv-head">
      <div><h1>Welcome back, {name.split(' ')[0]}</h1><p>Everything happening on bappi.online, updated every 10 seconds.</p></div>
      <div className="lv-tools">
        <span className={`lv-live${live && !error ? '' : ' off'}`} title={at ? `Updated ${updated}` : undefined}><i />{live && !error ? `Live · ${updated}` : 'Paused'}</span>
        <div className="lv-seg" role="group" aria-label="Time range">{RANGES.map(([d, label]) => <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>{label}</button>)}</div>
        <button className="lv-btn" onClick={exportCsv} disabled={!data}><FileDown size={15} /> CSV</button>
        {isSuper && <Link className="lv-btn" href="/admin/backup" title="Save all data and code to your PC"><Database size={15} /> Backup</Link>}
      </div>
    </section>
    {error && <p className="lv-err">{error}</p>}
    {!data && !error && <p className="lv-empty" style={{ marginTop: 20 }}><Loader2 className="spin" size={16} /> Loading live data…</p>}
    {data && <>
      <section className="lv-kpis">{kpis.map(([label, value, sub, icon, color, spark]) => <div key={label} className="lv-kpi" style={{ ['--kc' as string]: color }}>
        <span>{icon}{label}</span><strong>{fmt(value)}</strong><em>{sub}</em>{spark.length > 1 && <Spark values={spark} color={color} />}
      </div>)}</section>

      <div className="lv-grid">
        <section className="lv-card">
          <h2>Traffic and tool use<small>{RANGES.find(r => r[0] === days)?.[1]}</small></h2>
          <div className="lv-legend">{LINES.map(l => <button key={l.key} className={shown[l.key] ? '' : 'off'} onClick={() => setShown(v => ({ ...v, [l.key]: !v[l.key] }))} aria-pressed={shown[l.key]}><i style={{ background: l.color }} />{l.label}</button>)}</div>
          <AreaChart days={s.map(p => p.day)} lines={LINES.filter(l => shown[l.key]).map(l => ({ key: l.key, label: l.label, color: l.color, values: s.map(p => p[l.key]) }))} />
        </section>
        <section className="lv-card">
          <h2><span className="live-dot" aria-hidden="true" /> Online now · {data.online.users.length + data.online.guests}</h2>
          {data.online.users.length || data.online.guests ? <div className="lv-online">
            {data.online.users.map(u => <span key={u.id} title={u.page ?? ''}><Face name={u.name} avatarUrl={u.avatarUrl} size={24} />{u.name}{u.page && <small>{u.page}</small>}</span>)}
            {data.online.guests > 0 && <span><Users size={16} /> {data.online.guests} guest{data.online.guests === 1 ? '' : 's'}</span>}
          </div> : <p className="lv-empty">Nobody right now.</p>}
          <h2 style={{ marginTop: 20 }}>Health</h2>
          <Health h={data.health} />
        </section>
      </div>

      <div className="lv-grid even">
        <section className="lv-card">
          <h2><Wrench size={16} /> Most used tools<small>{fmt(runs)} runs · {fmt(fails)} errors</small></h2>
          {data.tools.length ? <>
            <Bars rows={data.tools.slice(0, 8).map(r => ({ label: r.name, value: r.opens, sub: `${r.runs} runs · ${r.people} people` }))} />
            <div className="lv-rings" style={{ marginTop: 18 }}>
              <Ring value={runs} total={runs + fails} label="Runs that worked" />
              <Ring value={data.tools.reduce((n, r) => n + r.runs, 0)} total={data.tools.reduce((n, r) => n + r.opens, 0)} color="var(--blurple)" label="Opens that ended in a run" />
            </div>
          </> : <p className="lv-empty">No tool use in this period.</p>}
        </section>
        <section className="lv-card">
          <h2><Users size={16} /> Most active people<small><button className="lv-btn" onClick={exportUsers}><FileDown size={13} /> CSV</button></small></h2>
          {data.users.length ? <div className="lv-scroll"><table className="lv-table">
            <thead><tr><th>#</th><th>Person</th><th>Uses most</th><th className="n">Runs</th><th className="n">AI</th><th className="n">Views</th></tr></thead>
            <tbody>{data.users.slice(0, 10).map((u, i) => <tr key={u.id} className="click" onClick={() => setPerson(u.id)} title="See everything this person did">
              <td><span className={`lv-rank r${i + 1}`}>{i + 1}</span></td>
              <td><span className="lv-who"><Face name={u.name} avatarUrl={u.avatarUrl} size={26} />{u.name}</span></td>
              <td>{u.favTool ? <span className="lv-pill">{u.favTool}</span> : '—'}</td>
              <td className="n">{fmt(u.toolRuns)}</td><td className="n">{fmt(u.ai)}</td><td className="n">{fmt(u.views)}</td>
            </tr>)}</tbody>
          </table></div> : <p className="lv-empty">No signed-in activity in this period.</p>}
        </section>
      </div>

      <div className="lv-grid">
        <section className="lv-card">
          <h2>Happening now<small>last {data.feed.length} events</small></h2>
          {data.feed.length ? <ul className="lv-feed">{data.feed.map(f => {
            const [icon, color] = FEED_ICON[f.kind]
            return <li key={f.at + f.text} className={fresh.has(f.at + f.text) ? 'new' : ''}>
              <span className="dot" style={{ ['--fc' as string]: color }}>{icon}</span>
              <span>{f.userId ? <b role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => setPerson(f.userId!)} onKeyDown={e => { if (e.key === 'Enter') setPerson(f.userId!) }}>{f.who}</b> : <b>{f.who}</b>} {f.text}</span>
              <time dateTime={f.at}>{ago(f.at)}</time>
            </li>
          })}</ul> : <p className="lv-empty">Nothing yet.</p>}
        </section>
        <section className="lv-card">
          <h2>Business</h2>
          <ul className="lv-health">
            <li className="ok"><Crown size={16} /> ReelFly Premium sales <span>{data.sales ? `${data.sales.count} · ${fmt(data.sales.amount)} BDT` : '—'}</span></li>
            <li className="ok"><Package size={16} /> Software downloads <span>{data.downloads ? `${data.downloads.count} (${data.downloads.total} total)` : '—'}</span></li>
            <li className="ok"><Sparkles size={16} /> AI metadata <span>{fmt(sum('ai'))}</span></li>
          </ul>
        </section>
      </div>
    </>}
    {person !== null && <UserPanel id={person} onClose={closePerson} />}
  </>
}

function Health({ h }: { h: Live['health'] }) {
  if (!h) return <p className="lv-empty">Checks unavailable.</p>
  const scanAge = h.lastScan ? (Date.now() - new Date(h.lastScan).getTime()) / 36e5 : null
  return <ul className="lv-health">
    <li className={h.aiConnected ? 'ok' : 'bad'}>{h.aiConnected ? <CheckCircle2 size={16} /> : <XCircle size={16} />} AI provider<span>{h.aiConnected ? 'Connected' : 'Not set up'}</span></li>
    <li className={h.backupKey ? 'ok' : 'warn'}>{h.backupKey ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />} Daily PC backup key<span>{h.backupKey ? 'Set' : 'Missing in Vercel'}</span></li>
    <li className={scanAge !== null && scanAge < 30 ? 'ok' : 'warn'}>{scanAge !== null && scanAge < 30 ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />} Team hours scan<span>{h.lastScan ? ago(h.lastScan) : 'Never'}</span></li>
    {h.failing.length ? h.failing.map(f => <li key={f.tool} className="bad"><Bot size={16} /> {f.tool} is failing<span>{f.fails} of {f.tries} in 24 h</span></li>)
      : <li className="ok"><CheckCircle2 size={16} /> Tools<span>No error spikes in 24 h</span></li>}
  </ul>
}

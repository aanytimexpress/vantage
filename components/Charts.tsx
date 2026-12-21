'use client'

import TeamFace from './TeamFace'
import { HeadFace, RankBadge, TargetBadge } from './HourBadges'
import { MIN_MONTH_HOURS, meetsTarget, mulaCounts, taglineOf } from '@/lib/employees'

type Summary = { employee: string; minutes: number; dayMap: Map<string, { minutes: number }> }
const hours = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`
const short = (name: string) => (name === name.toUpperCase() ? name.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : name)

// Two simple charts drawn with plain HTML: hours per person, and team hours per day.
export default function Charts({ summaries, year, month, daysInMonth }: { summaries: Summary[]; year: number; month: number; daysInMonth: number }) {
  const people = [...summaries].filter(s => s.minutes > 0).sort((a, b) => b.minutes - a.minutes)
  const top = Math.max(1, people[0]?.minutes ?? 1)
  const mulas = mulaCounts(summaries)
  const target = MIN_MONTH_HOURS * 60
  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`
    const minutes = summaries.reduce((sum, s) => sum + (s.dayMap.get(iso)?.minutes ?? 0), 0)
    return { day: i + 1, minutes, fri: new Date(Date.UTC(year, month, i + 1)).getUTCDay() === 5 }
  })
  const dayTop = Math.max(60, ...days.map(d => d.minutes))
  const busiest = days.reduce((best, d) => d.minutes > best.minutes ? d : best, days[0])
  if (!people.length) return null
  return <section className="charts" aria-label="Charts">
    <div className="chart-card chart-people">
      <div className="chart-head"><h2>Hours by person</h2><span><i className="zdot ok" />{MIN_MONTH_HOURS}h+ · <i className="zdot low" />under {MIN_MONTH_HOURS}h</span></div>
      <div className="hbars">
        {people.map((s, i) => <div className={`hbar${i < 3 ? ` podium p${i + 1}` : ''}`} key={s.employee} title={`${short(s.employee)}: ${hours(s.minutes)}`}>
          <span className="hbar-name" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{i >= 3 && <RankBadge rank={i + 1} />}<HeadFace name={s.employee} rank={i + 1} minutes={s.minutes} size={20} bigSize={32} mulas={mulas.get(s.employee)} /><span className="hbar-text"><span className="hbar-who">{short(s.employee)}</span>{taglineOf(s.employee) && <small className="tagline">{taglineOf(s.employee)}</small>}</span><TargetBadge minutes={s.minutes} /></span>
          <span className="hbar-track"><span className={`hbar-fill ${meetsTarget(s.minutes) ? 'zone-ok' : 'zone-low'}`} style={{ width: `${Math.max(3, (s.minutes / top) * 100)}%`, animationDelay: `${i * 40}ms` }} />{target <= top && <i className="hbar-target" style={{ left: `${(target / top) * 100}%` }} aria-hidden="true" />}</span>
          <span className="hbar-val">{hours(s.minutes)}</span>
        </div>)}
      </div>
    </div>
    <div className="chart-card">
      <div className="chart-head"><h2>Team hours by day</h2>{busiest?.minutes ? <span>Busiest: day {busiest.day}, {hours(busiest.minutes)}</span> : null}</div>
      <div className="vbars" role="img" aria-label="Team hours for each day of the month">
        {days.map(d => <div key={d.day} className={`vbar${d.fri ? ' fri' : ''}`} title={`Day ${d.day}: ${d.minutes ? hours(d.minutes) : 'no hours'}`}>
          <span className="vbar-fill" style={{ height: `${d.minutes ? Math.max(4, (d.minutes / dayTop) * 100) : 0}%` }} />
          <em>{d.day % 5 === 0 || d.day === 1 ? d.day : ''}</em>
        </div>)}
      </div>
      <p className="chart-note">Fridays are lighter. Hover a bar to see the hours.</p>
    </div>
  </section>
}

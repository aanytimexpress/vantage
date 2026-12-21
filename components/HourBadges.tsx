import { MIN_MONTH_HOURS, meetsTarget } from '@/lib/employees'

// Medal for the top three, a plain number for everyone else.
export function RankBadge({ rank }: { rank: number }) {
  if (rank > 3) return <b className="rank" aria-label={`Rank ${rank}`}>{rank}</b>
  const label = rank === 1 ? '1st' : rank === 2 ? '2nd' : '3rd'
  return <b className={`medal m${rank}`} aria-label={`${label} place`} title={`${label} place`}>
    <svg viewBox="0 0 24 28" aria-hidden="true">
      <path className="medal-ribbon" d="M6 0h5l2 9H8zM13 0h5l-2 9h-5z" />
      <circle className="medal-disc" cx="12" cy="17" r="9.5" />
      <circle className="medal-ring" cx="12" cy="17" r="7" />
      <text x="12" y="20.6" textAnchor="middle">{rank}</text>
    </svg>
    {rank === 1 && <i className="medal-crown" aria-hidden="true">👑</i>}
  </b>
}

// Green tick once someone reaches the monthly target, a radish until then.
// The top three by hours never get the radish, only the tick once they reach the target.
export function TargetBadge({ minutes, rank }: { minutes: number; rank?: number }) {
  if (meetsTarget(minutes)) return <b className="tbadge ok" title={`${MIN_MONTH_HOURS} hours done`} aria-label={`${MIN_MONTH_HOURS} hours done`}>
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.4l3 3 6-6.4" /></svg>{MIN_MONTH_HOURS}h
  </b>
  if (rank && rank <= 3) return null
  return <b className="tbadge mula" title={`${MIN_MONTH_HOURS} hours not reached yet`} aria-label={`${MIN_MONTH_HOURS} hours not reached yet`}>
    <svg viewBox="0 0 20 26" aria-hidden="true">
      <path fill="#3fae5a" d="M10 9C8 5 5 3 3 4c1 3 4 5 7 5zM10 9c2-4 5-6 7-5-1 3-4 5-7 5zM10 9c-1-4 0-7 0-8 1 1 2 4 0 8z" />
      <path fill="#f4f1ea" stroke="#d9d2c3" strokeWidth=".8" d="M10 8.5c3.6 0 5 2.6 4.4 6.6-.6 3.8-2.6 7.6-4.4 10.4-1.8-2.8-3.8-6.6-4.4-10.4-.6-4 .8-6.6 4.4-6.6z" />
      <path stroke="#e3a6b8" strokeWidth=".9" strokeLinecap="round" d="M7.6 12.6h1.8M11 15.4h1.6M8.4 18.2h1.4" />
    </svg>
  </b>
}

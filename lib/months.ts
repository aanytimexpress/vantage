// The months the team's hours can be looked up for: from 2024 up to this month, Bangladesh time. The list of years
// grows by itself (it was typed by hand once, and on 1 January 2027 the page scanned December 2027).
const FIRST_YEAR = 2024
export function thisMonth(now = new Date()) {
  const d = new Date(now.getTime() + 6 * 3600_000)
  return { month: d.getUTCMonth(), year: d.getUTCFullYear() }
}
export const yearOptions = (now?: Date) => { const { year } = thisMonth(now); return Array.from({ length: year - FIRST_YEAR + 1 }, (_, i) => year - i) }
export const isFuture = (month: number, year: number, now?: Date) => { const t = thisMonth(now); return year > t.year || (year === t.year && month > t.month) }
/** The year to show for a picked month: in January, "December" means last December. */
export const yearFor = (month: number, year: number, now?: Date) => isFuture(month, year, now) ? thisMonth(now).year - 1 : year

import { sql } from './db'

// Total page views for the public "visits" counter. The count starts from the page views Vercel Web Analytics
// had recorded when the counter went live (Vercel's free plan only keeps the last 31 days, from 17 Oct 2026),
// and every page view after that is added here.
export const VISITS_START = Number(process.env.VISITS_START ?? 0) || 1284
let ready: Promise<unknown> | null = null
async function ensure() {
  ready ??= (async () => {
    await sql()`CREATE TABLE IF NOT EXISTS site_counters (key text PRIMARY KEY, value bigint NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now())`
    await sql()`INSERT INTO site_counters (key, value) VALUES ('pageviews', ${VISITS_START}) ON CONFLICT (key) DO NOTHING`
  })().catch(error => { ready = null; throw error })
  await ready
}
export async function addVisit() {
  await ensure()
  const rows = await sql()`UPDATE site_counters SET value = value + 1, updated_at = now() WHERE key = 'pageviews' RETURNING value`
  return Number(rows[0]?.value ?? VISITS_START)
}
export async function totalVisits() {
  await ensure()
  const rows = await sql()`SELECT value FROM site_counters WHERE key = 'pageviews'`
  return Number(rows[0]?.value ?? VISITS_START)
}

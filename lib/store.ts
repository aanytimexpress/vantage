import { neon } from '@neondatabase/serverless'

// Saved team scans live in the project's Neon Postgres database (DATABASE_URL, set by the Vercel integration).
// One row per channel and month; scanning the same month again replaces it.
export type SavedScan = { month: number; year: number; channelId: string; savedAt: string; inspected: number; complete: boolean; members: unknown }

const url = process.env.DATABASE_URL
let ready: Promise<unknown> | null = null

function sql() {
  if (!url) throw new Error('DATABASE_URL is not set')
  return neon(url)
}

async function ensureTable() {
  ready ??= sql()`CREATE TABLE IF NOT EXISTS team_scans (
    channel_id text NOT NULL,
    year int NOT NULL,
    month int NOT NULL,
    saved_at timestamptz NOT NULL DEFAULT now(),
    inspected int NOT NULL,
    complete boolean NOT NULL,
    members jsonb NOT NULL,
    PRIMARY KEY (channel_id, year, month)
  )`.catch(error => { ready = null; throw error })
  await ready
}

export async function saveScan(scan: Omit<SavedScan, 'savedAt'>): Promise<string> {
  await ensureTable()
  const rows = await sql()`
    INSERT INTO team_scans (channel_id, year, month, saved_at, inspected, complete, members)
    VALUES (${scan.channelId}, ${scan.year}, ${scan.month}, now(), ${scan.inspected}, ${scan.complete}, ${JSON.stringify(scan.members)}::jsonb)
    ON CONFLICT (channel_id, year, month) DO UPDATE
      SET saved_at = now(), inspected = EXCLUDED.inspected, complete = EXCLUDED.complete, members = EXCLUDED.members
    RETURNING saved_at`
  return new Date(rows[0].saved_at as string).toISOString()
}

export async function loadScan(channelId: string, month: number, year: number): Promise<SavedScan | null> {
  await ensureTable()
  const rows = await sql()`
    SELECT channel_id, year, month, saved_at, inspected, complete, members
    FROM team_scans WHERE channel_id = ${channelId} AND year = ${year} AND month = ${month}`
  const row = rows[0]
  if (!row) return null
  return { channelId: row.channel_id as string, year: row.year as number, month: row.month as number, savedAt: new Date(row.saved_at as string).toISOString(), inspected: row.inspected as number, complete: row.complete as boolean, members: row.members }
}

import { sql } from './db'
import { totalVisits } from './visits'

// Public numbers for the home page: aggregates only, never anything about a person.
export type HomeStats = { visits: number | null; toolRuns: number | null; templates: number | null }

const safe = async <T>(run: () => Promise<T>): Promise<T | null> => { try { return await run() } catch { return null } }
const count = async (rows: Promise<Record<string, unknown>[]>) => Number((await rows)[0]?.n ?? 0)

export async function homeStats(): Promise<HomeStats> {
  const [visits, toolRuns, templates] = await Promise.all([
    safe(totalVisits),
    // Finished tool runs in the last 30 days (opening a tool alone does not count).
    safe(() => count(sql()`SELECT count(*)::int AS n FROM usage_events WHERE kind = 'complete' AND at > now() - interval '30 days'`)),
    // Templates the Adobe Stock Metadata Generator has written titles and keywords for.
    safe(() => count(sql()`SELECT count(*)::int AS n FROM metadata_generations WHERE status = 'done'`)),
  ])
  return { visits, toolRuns, templates }
}

import { sql } from './db'
import { TOOLS } from './tools'

// Site analytics for the admin dashboard and each user's own dashboard.
// Page views are counted per day (and per page), unique visitors per day by their random browser id, and
// signed-in users' page views per day. No IP addresses, file names or file contents are stored.
// Tool use comes from usage_events (lib/tool-store.ts), AI metadata from metadata_generations.

const TZ = 'Asia/Dhaka'
let ready: Promise<unknown> | null = null
export async function ensureAnalytics() {
  ready ??= (async () => {
    await sql()`CREATE TABLE IF NOT EXISTS page_views_daily (day date NOT NULL, path text NOT NULL, views int NOT NULL DEFAULT 0, PRIMARY KEY (day, path))`
    await sql()`CREATE TABLE IF NOT EXISTS page_visitors_daily (day date NOT NULL, visitor text NOT NULL, PRIMARY KEY (day, visitor))`
    await sql()`CREATE TABLE IF NOT EXISTS user_views_daily (day date NOT NULL, user_id int NOT NULL, views int NOT NULL DEFAULT 0, PRIMARY KEY (day, user_id))`
    await sql()`CREATE TABLE IF NOT EXISTS usage_events (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), tool_id text NOT NULL, kind text NOT NULL, user_id int, visitor_id text, items int NOT NULL DEFAULT 0)`
  })().catch(error => { ready = null; throw error })
  await ready
}

// Only the page's address without query or hash, and only paths that look like ours.
const cleanPath = (path: string) => {
  const p = (path || '/').split(/[?#]/)[0].slice(0, 80)
  return /^\/[a-z0-9/_.-]*$/i.test(p) ? p : '/'
}
export async function recordPageView(path: string, visitorId: string | null, userId: number | null) {
  await ensureAnalytics()
  const p = cleanPath(path)
  const db = sql()
  await Promise.all([
    db`INSERT INTO page_views_daily (day, path, views) VALUES ((now() AT TIME ZONE ${TZ})::date, ${p}, 1)
      ON CONFLICT (day, path) DO UPDATE SET views = page_views_daily.views + 1`,
    visitorId ? db`INSERT INTO page_visitors_daily (day, visitor) VALUES ((now() AT TIME ZONE ${TZ})::date, ${visitorId}) ON CONFLICT DO NOTHING` : null,
    userId ? db`INSERT INTO user_views_daily (day, user_id, views) VALUES ((now() AT TIME ZONE ${TZ})::date, ${userId}, 1)
      ON CONFLICT (day, user_id) DO UPDATE SET views = user_views_daily.views + 1` : null,
  ])
  // Visitor ids are only needed to count unique visitors per day: keep the last 400 days.
  if (Math.random() < 0.01) await db`DELETE FROM page_visitors_daily WHERE day < (now() AT TIME ZONE ${TZ})::date - 400`.catch(() => {})
}

export const toolName = (id: string) => TOOLS.find(t => t.id === id)?.name ?? id.replace(/-/g, ' ').replace(/^\w/, c => c.toUpperCase())
const num = (v: unknown) => Number(v ?? 0) || 0
const iso = (v: unknown) => v ? new Date(v as string).toISOString() : null
const day = (v: unknown) => typeof v === 'string' ? v.slice(0, 10) : new Date(v as string).toISOString().slice(0, 10)
// A query that may hit a table which does not exist yet (a feature never used) gives its fallback instead.
async function safe<T>(run: () => Promise<T>, fallback: T): Promise<T> { try { return await run() } catch { return fallback } }

export type DayPoint = { day: string; views: number; visitors: number; opens: number; runs: number; fails: number; ai: number }
export type ToolRow = { id: string; name: string; opens: number; runs: number; fails: number; items: number; people: number }
export type UserRow = { id: number; name: string; avatarUrl: string | null; role: string; actions: number; toolRuns: number; ai: number; views: number; favTool: string | null; lastActive: string | null }
export type FeedItem = { at: string; kind: 'tool' | 'ai' | 'signup' | 'download' | 'sale' | 'admin'; who: string; text: string; userId?: number | null }

// Days in the range, oldest first, as YYYY-MM-DD in Bangladesh time.
async function dayList(days: number) {
  const rows = await sql()`SELECT to_char(d, 'YYYY-MM-DD') AS day FROM generate_series((now() AT TIME ZONE ${TZ})::date - ${days - 1}::int, (now() AT TIME ZONE ${TZ})::date, interval '1 day') AS d`
  return rows.map(r => r.day as string)
}

// Everything the admin Overview shows, for the last `days` days (1 = today).
export async function adminOverview(days: number) {
  await ensureAnalytics()
  const db = sql()
  const [list, today, series, tools, users, feed, sales, downloads, health] = await Promise.all([
    dayList(days),
    safe(async () => (await db`SELECT
        (SELECT coalesce(sum(views), 0) FROM page_views_daily WHERE day = (now() AT TIME ZONE ${TZ})::date) AS views,
        (SELECT count(*) FROM page_visitors_daily WHERE day = (now() AT TIME ZONE ${TZ})::date) AS visitors,
        (SELECT count(*) FROM usage_events WHERE kind = 'open' AND (at AT TIME ZONE ${TZ})::date = (now() AT TIME ZONE ${TZ})::date) AS opens,
        (SELECT count(*) FROM usage_events WHERE kind = 'complete' AND (at AT TIME ZONE ${TZ})::date = (now() AT TIME ZONE ${TZ})::date) AS runs,
        (SELECT count(*) FROM usage_events WHERE kind = 'fail' AND (at AT TIME ZONE ${TZ})::date = (now() AT TIME ZONE ${TZ})::date) AS fails,
        (SELECT count(*) FROM metadata_generations WHERE status = 'done' AND (created_at AT TIME ZONE ${TZ})::date = (now() AT TIME ZONE ${TZ})::date) AS ai,
        (SELECT count(*) FROM app_users WHERE (created_at AT TIME ZONE ${TZ})::date = (now() AT TIME ZONE ${TZ})::date) AS signups,
        (SELECT count(*) FROM app_users) AS accounts,
        (SELECT count(*) FROM app_users WHERE status = 'active' AND last_login_at > now() - interval '30 days') AS active30`)[0], null),
    safe(async () => {
      const [pv, uv, ev, ai] = await Promise.all([
        db`SELECT day, sum(views) AS n FROM page_views_daily WHERE day > (now() AT TIME ZONE ${TZ})::date - ${days}::int GROUP BY day`,
        db`SELECT day, count(*) AS n FROM page_visitors_daily WHERE day > (now() AT TIME ZONE ${TZ})::date - ${days}::int GROUP BY day`,
        db`SELECT (at AT TIME ZONE ${TZ})::date AS day, count(*) FILTER (WHERE kind = 'open') AS opens, count(*) FILTER (WHERE kind = 'complete') AS runs, count(*) FILTER (WHERE kind = 'fail') AS fails
          FROM usage_events WHERE at > now() - make_interval(days => ${days + 1}) GROUP BY 1`,
        db`SELECT (created_at AT TIME ZONE ${TZ})::date AS day, count(*) AS n FROM metadata_generations WHERE status = 'done' AND created_at > now() - make_interval(days => ${days + 1}) GROUP BY 1`,
      ])
      const m = new Map<string, Omit<DayPoint, 'day'>>()
      const at = (d: unknown) => { const k = day(d); if (!m.has(k)) m.set(k, { views: 0, visitors: 0, opens: 0, runs: 0, fails: 0, ai: 0 }); return m.get(k)! }
      pv.forEach(r => { at(r.day).views = num(r.n) }); uv.forEach(r => { at(r.day).visitors = num(r.n) })
      ev.forEach(r => { const x = at(r.day); x.opens = num(r.opens); x.runs = num(r.runs); x.fails = num(r.fails) })
      ai.forEach(r => { at(r.day).ai = num(r.n) })
      return m
    }, new Map<string, Omit<DayPoint, 'day'>>()),
    safe(async () => (await db`SELECT tool_id, count(*) FILTER (WHERE kind = 'open') AS opens, count(*) FILTER (WHERE kind = 'complete') AS runs,
        count(*) FILTER (WHERE kind = 'fail') AS fails, coalesce(sum(items) FILTER (WHERE kind = 'complete'), 0) AS items,
        count(DISTINCT coalesce('u' || user_id::text, 'g' || visitor_id)) AS people
      FROM usage_events WHERE at > now() - make_interval(days => ${days}) GROUP BY tool_id ORDER BY 2 DESC, 3 DESC`)
      .map(r => ({ id: r.tool_id as string, name: toolName(r.tool_id as string), opens: num(r.opens), runs: num(r.runs), fails: num(r.fails), items: num(r.items), people: num(r.people) })), [] as ToolRow[]),
    safe(() => topUsers(days, 20), [] as UserRow[]),
    safe(() => recentFeed(30), [] as FeedItem[]),
    safe(async () => (await db`SELECT count(*) FILTER (WHERE paid_at > now() - make_interval(days => ${days})) AS n, coalesce(sum(amount) FILTER (WHERE paid_at > now() - make_interval(days => ${days})), 0) AS amount, count(*) AS total
      FROM reelfly_orders WHERE status = 'paid'`)[0], null),
    safe(async () => (await db`SELECT count(*) FILTER (WHERE created_at > now() - make_interval(days => ${days})) AS n, count(*) AS total FROM software_download_events`)[0], null),
    safe(() => healthChecks(), null),
  ])
  return {
    days,
    updatedAt: new Date().toISOString(),
    today: today ? { views: num(today.views), visitors: num(today.visitors), opens: num(today.opens), runs: num(today.runs), fails: num(today.fails), ai: num(today.ai), signups: num(today.signups), accounts: num(today.accounts), active30: num(today.active30) } : null,
    series: list.map(d => ({ day: d, ...(series.get(d) ?? { views: 0, visitors: 0, opens: 0, runs: 0, fails: 0, ai: 0 }) })) as DayPoint[],
    tools,
    users,
    feed,
    sales: sales ? { count: num(sales.n), amount: num(sales.amount), total: num(sales.total) } : null,
    downloads: downloads ? { count: num(downloads.n), total: num(downloads.total) } : null,
    health,
  }
}

// The most active signed-in users: tool runs + AI generations + page views, with the tool each uses most.
export async function topUsers(days: number, limit: number): Promise<UserRow[]> {
  await ensureAnalytics()
  const rows = await sql()`WITH ev AS (
      SELECT user_id, tool_id, count(*) FILTER (WHERE kind = 'complete') AS runs, count(*) AS n, max(at) AS last FROM usage_events
      WHERE user_id IS NOT NULL AND at > now() - make_interval(days => ${days}) GROUP BY user_id, tool_id),
    ai AS (SELECT user_id, count(*) AS n, max(created_at) AS last FROM metadata_generations WHERE status = 'done' AND created_at > now() - make_interval(days => ${days}) GROUP BY user_id),
    pv AS (SELECT user_id, sum(views) AS n FROM user_views_daily WHERE day > (now() AT TIME ZONE ${TZ})::date - ${days}::int GROUP BY user_id),
    t AS (SELECT u.id, u.name, u.avatar_url, u.role, u.last_login_at,
      coalesce((SELECT sum(runs) FROM ev WHERE ev.user_id = u.id), 0) AS tool_runs,
      (SELECT tool_id FROM ev WHERE ev.user_id = u.id ORDER BY n DESC, runs DESC LIMIT 1) AS fav,
      (SELECT max(last) FROM ev WHERE ev.user_id = u.id) AS ev_last,
      coalesce((SELECT n FROM ai WHERE ai.user_id = u.id), 0) AS ai,
      (SELECT last FROM ai WHERE ai.user_id = u.id) AS ai_last,
      coalesce((SELECT n FROM pv WHERE pv.user_id = u.id), 0) AS views
      FROM app_users u WHERE u.status = 'active')
    SELECT *, tool_runs + ai + views AS actions FROM t WHERE tool_runs + ai + views > 0 ORDER BY actions DESC, name LIMIT ${limit}`
  return rows.map(r => {
    const last = [r.ev_last, r.ai_last, r.last_login_at].filter(Boolean).map(v => new Date(v as string).getTime())
    return { id: num(r.id), name: r.name as string, avatarUrl: (r.avatar_url as string) ?? null, role: r.role as string, actions: num(r.actions), toolRuns: num(r.tool_runs), ai: num(r.ai), views: num(r.views),
      favTool: r.fav ? toolName(r.fav as string) : (num(r.ai) ? toolName('adobe-stock-metadata-generator') : null), lastActive: last.length ? new Date(Math.max(...last)).toISOString() : null }
  })
}

// What just happened on the site, newest first. AI generations are grouped per person per minute.
export async function recentFeed(limit: number): Promise<FeedItem[]> {
  await ensureAnalytics()
  const db = sql()
  const [ev, ai, signups, dl, sales, admin] = await Promise.all([
    safe(() => db`SELECT e.at, e.tool_id, e.items, e.user_id, u.name FROM usage_events e LEFT JOIN app_users u ON u.id = e.user_id
      WHERE e.kind = 'complete' ORDER BY e.at DESC LIMIT ${limit}`, []),
    safe(() => db`SELECT date_trunc('minute', m.created_at) AS at, m.user_id, u.name, count(*) AS n FROM metadata_generations m LEFT JOIN app_users u ON u.id = m.user_id
      WHERE m.status = 'done' AND m.created_at > now() - interval '30 days' GROUP BY 1, 2, 3 ORDER BY 1 DESC LIMIT ${limit}`, []),
    safe(() => db`SELECT created_at AS at, id, name FROM app_users ORDER BY created_at DESC LIMIT 10`, []),
    safe(() => db`SELECT d.created_at AS at, s.name FROM software_download_events d LEFT JOIN software_items s ON s.id = d.item_id ORDER BY d.created_at DESC LIMIT 10`, []),
    safe(() => db`SELECT paid_at AS at, amount FROM reelfly_orders WHERE status = 'paid' AND paid_at IS NOT NULL ORDER BY paid_at DESC LIMIT 10`, []),
    safe(() => db`SELECT at, actor_id, actor_name, action FROM activity_log ORDER BY at DESC LIMIT 15`, []),
  ])
  const out: FeedItem[] = [
    ...ev.map(r => ({ at: iso(r.at)!, kind: 'tool' as const, who: (r.name as string) ?? 'A guest', userId: (r.user_id as number) ?? null, text: `used ${toolName(r.tool_id as string)}${num(r.items) > 1 ? ` (${num(r.items)} files)` : ''}` })),
    ...ai.map(r => ({ at: iso(r.at)!, kind: 'ai' as const, who: (r.name as string) ?? 'Someone', userId: (r.user_id as number) ?? null, text: `generated AI metadata for ${num(r.n)} template${num(r.n) === 1 ? '' : 's'}` })),
    ...signups.map(r => ({ at: iso(r.at)!, kind: 'signup' as const, who: r.name as string, userId: num(r.id), text: 'created an account' })),
    ...dl.map(r => ({ at: iso(r.at)!, kind: 'download' as const, who: 'Someone', text: `downloaded ${(r.name as string) ?? 'a file'} from the Software Library` })),
    ...sales.map(r => ({ at: iso(r.at)!, kind: 'sale' as const, who: 'ReelFly', text: `Premium sold for ${num(r.amount)} BDT` })),
    ...admin.map(r => ({ at: iso(r.at)!, kind: 'admin' as const, who: (r.actor_name as string) ?? 'Admin', userId: (r.actor_id as number) ?? null, text: String(r.action ?? '').slice(0, 140) })),
  ]
  return out.filter(x => x.at).sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit)
}

// Small checks the admin should know about.
async function healthChecks() {
  const db = sql()
  const [ai, scan, spikes] = await Promise.all([
    safe(async () => { const { getAiSettings, targets } = await import('./ai'); return targets(await getAiSettings()).length > 0 }, false),
    safe(async () => iso((await db`SELECT max(saved_at) AS at FROM team_scans`)[0]?.at), null as string | null),
    safe(async () => (await db`SELECT tool_id, count(*) FILTER (WHERE kind = 'fail') AS fails, count(*) FILTER (WHERE kind IN ('complete', 'fail')) AS tries
      FROM usage_events WHERE at > now() - interval '24 hours' GROUP BY tool_id`).filter(r => num(r.fails) >= 3 && num(r.fails) / Math.max(1, num(r.tries)) >= 0.3)
      .map(r => ({ tool: toolName(r.tool_id as string), fails: num(r.fails), tries: num(r.tries) })), [] as { tool: string; fails: number; tries: number }[]),
  ])
  return { aiConnected: ai, backupKey: Boolean(process.env.BACKUP_KEY), lastScan: scan, failing: spikes }
}

// One person's activity: totals, tools they use, the last 30 days and what they did recently.
export async function userActivity(userId: number) {
  await ensureAnalytics()
  const db = sql()
  const [list, totals, perTool, ev, ai, pv, recentEv, recentAi, user] = await Promise.all([
    dayList(30),
    safe(async () => (await db`SELECT
        (SELECT count(*) FROM usage_events WHERE user_id = ${userId} AND kind = 'complete') AS runs,
        (SELECT coalesce(sum(items), 0) FROM usage_events WHERE user_id = ${userId} AND kind = 'complete') AS items,
        (SELECT count(*) FROM usage_events WHERE user_id = ${userId} AND kind = 'open') AS opens,
        (SELECT count(*) FROM metadata_generations WHERE user_id = ${userId} AND status = 'done') AS ai,
        (SELECT coalesce(sum(views), 0) FROM user_views_daily WHERE user_id = ${userId}) AS views,
        (SELECT count(DISTINCT tool_id) FROM usage_events WHERE user_id = ${userId}) AS tools,
        (SELECT min(at) FROM usage_events WHERE user_id = ${userId}) AS first_tool`)[0], null),
    safe(async () => (await db`SELECT tool_id, count(*) FILTER (WHERE kind = 'open') AS opens, count(*) FILTER (WHERE kind = 'complete') AS runs, coalesce(sum(items) FILTER (WHERE kind = 'complete'), 0) AS items, max(at) AS last
      FROM usage_events WHERE user_id = ${userId} GROUP BY tool_id ORDER BY 2 DESC`).map(r => ({ id: r.tool_id as string, name: toolName(r.tool_id as string), opens: num(r.opens), runs: num(r.runs), items: num(r.items), last: iso(r.last) })),
      [] as { id: string; name: string; opens: number; runs: number; items: number; last: string | null }[]),
    safe(() => db`SELECT (at AT TIME ZONE ${TZ})::date AS day, count(*) FILTER (WHERE kind = 'complete') AS n FROM usage_events WHERE user_id = ${userId} AND at > now() - interval '31 days' GROUP BY 1`, []),
    safe(() => db`SELECT (created_at AT TIME ZONE ${TZ})::date AS day, count(*) AS n FROM metadata_generations WHERE user_id = ${userId} AND status = 'done' AND created_at > now() - interval '31 days' GROUP BY 1`, []),
    safe(() => db`SELECT day, views AS n FROM user_views_daily WHERE user_id = ${userId} AND day > (now() AT TIME ZONE ${TZ})::date - 31`, []),
    safe(() => db`SELECT at, tool_id, kind, items FROM usage_events WHERE user_id = ${userId} AND kind IN ('complete', 'fail') ORDER BY at DESC LIMIT 25`, []),
    safe(() => db`SELECT date_trunc('minute', created_at) AS at, count(*) AS n FROM metadata_generations WHERE user_id = ${userId} AND status = 'done' GROUP BY 1 ORDER BY 1 DESC LIMIT 25`, []),
    safe(async () => (await db`SELECT id, name, email, role, status, created_at, last_login_at, avatar_url FROM app_users WHERE id = ${userId}`)[0] ?? null, null),
  ])
  const m = new Map<string, { runs: number; ai: number; views: number }>()
  const at = (d: unknown) => { const k = day(d); if (!m.has(k)) m.set(k, { runs: 0, ai: 0, views: 0 }); return m.get(k)! }
  ev.forEach(r => { at(r.day).runs = num(r.n) }); ai.forEach(r => { at(r.day).ai = num(r.n) }); pv.forEach(r => { at(r.day).views = num(r.n) })
  const recent = [
    ...recentEv.map(r => ({ at: iso(r.at)!, text: `${r.kind === 'fail' ? 'Tried' : 'Used'} ${toolName(r.tool_id as string)}${num(r.items) > 1 ? ` · ${num(r.items)} files` : ''}${r.kind === 'fail' ? ' (it failed)' : ''}`, kind: r.kind === 'fail' ? 'fail' : 'tool' })),
    ...recentAi.map(r => ({ at: iso(r.at)!, text: `Generated AI metadata for ${num(r.n)} template${num(r.n) === 1 ? '' : 's'}`, kind: 'ai' })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 25)
  return {
    user: user ? { id: num(user.id), name: user.name as string, email: user.email as string, role: user.role as string, status: user.status as string, createdAt: iso(user.created_at), lastLoginAt: iso(user.last_login_at), avatarUrl: (user.avatar_url as string) ?? null } : null,
    totals: totals ? { runs: num(totals.runs), items: num(totals.items), opens: num(totals.opens), ai: num(totals.ai), views: num(totals.views), tools: num(totals.tools), firstTool: iso(totals.first_tool) } : { runs: 0, items: 0, opens: 0, ai: 0, views: 0, tools: 0, firstTool: null },
    perTool,
    series: list.map(d => ({ day: d, ...(m.get(d) ?? { runs: 0, ai: 0, views: 0 }) })),
    recent,
  }
}

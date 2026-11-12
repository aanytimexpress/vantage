import { sql } from "./db";
import { ensureExtras } from "./extras";
import { mergeTools, type ToolOverride } from "./tools";

// Admin changes to the registry live in app_settings under "tools".
async function ensureSettings() {
  await sql()`CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`;
}
export async function getOverrides(): Promise<Record<string, ToolOverride>> {
  try {
    await ensureSettings();
    const rows =
      await sql()`SELECT value FROM app_settings WHERE key = 'tools'`;
    return rows[0] ? JSON.parse(rows[0].value as string) : {};
  } catch {
    return {};
  }
}
export async function saveOverrides(value: Record<string, ToolOverride>) {
  await ensureSettings();
  await sql()`INSERT INTO app_settings (key, value) VALUES ('tools', ${JSON.stringify(value)}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}
export const getTools = async () => mergeTools(await getOverrides());

// ---------- Usage events (real tool usage numbers) ----------
let ready: Promise<unknown> | null = null;
async function ensureEvents() {
  await ensureExtras();
  ready ??=
    sql()`CREATE TABLE IF NOT EXISTS usage_events (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), tool_id text NOT NULL, kind text NOT NULL, user_id int, visitor_id text, items int NOT NULL DEFAULT 0)`
      .then(
        () =>
          sql()`CREATE INDEX IF NOT EXISTS usage_events_tool_at ON usage_events (tool_id, at)`,
      )
      .catch((error) => {
        ready = null;
        throw error;
      });
  await ready;
}
export async function recordEvent(
  toolId: string,
  kind: "open" | "complete" | "fail",
  userId: number | null,
  visitorId: string | null,
  items: number,
) {
  await ensureEvents();
  // One "open" per visitor per tool per 10 minutes, so reloads don't inflate the numbers.
  if (kind === "open") {
    const recent =
      await sql()`SELECT 1 FROM usage_events WHERE tool_id = ${toolId} AND kind = 'open' AND at > now() - interval '10 minutes'
AND ((${userId}::int IS NOT NULL AND user_id = ${userId}) OR (${userId}::int IS NULL AND visitor_id = ${visitorId})) LIMIT 1`;
    if (recent.length) return;
  }
  await sql()`INSERT INTO usage_events (tool_id, kind, user_id, visitor_id, items) VALUES (${toolId}, ${kind}, ${userId}, ${visitorId}, ${items})`;
}
export async function usageSummary(days = 30) {
  await ensureEvents();
  const rows =
    await sql()`SELECT tool_id, kind, count(*)::int AS n, coalesce(sum(items), 0)::int AS items FROM usage_events WHERE at > now() - make_interval(days => ${days}) GROUP BY tool_id, kind`;
  const out: Record<
    string,
    { opens: number; completes: number; fails: number; items: number }
  > = {};
  for (const row of rows) {
    const entry = (out[row.tool_id as string] ??= {
      opens: 0,
      completes: 0,
      fails: 0,
      items: 0,
    });
    if (row.kind === "open") entry.opens = row.n as number;
    if (row.kind === "complete") {
      entry.completes = row.n as number;
      entry.items = row.items as number;
    }
    if (row.kind === "fail") entry.fails = row.n as number;
  }
  return out;
}

import { createHash } from 'node:crypto'
import { sql } from './db'

// Creating tables takes many trips to the database, and every freshly started server used to repeat them all before
// its first answer. Now a mark of the setup code is kept in the database: the same code is not run again, and any
// change to it runs by itself on the next start (no version number to remember).
export async function setupOnce(name: string, run: () => Promise<unknown>) {
  const mark = createHash('sha256').update(run.toString()).digest('hex').slice(0, 16), key = `schema:${name}`
  try { if ((await sql()`SELECT value FROM app_settings WHERE key = ${key}`)[0]?.value === mark) return } catch { /* a new database */ }
  await run()
  await sql()`CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`
  await sql()`INSERT INTO app_settings (key, value) VALUES (${key}, ${mark}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`
}

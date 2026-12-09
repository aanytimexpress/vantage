import { sql } from './db'
import { DEFAULT_CHANNEL_ID, isValidChannelId } from './discord'

// Site-wide settings that only admins can change. Right now: the Discord report channel.
let ready: Promise<unknown> | null = null
async function ensureTable() {
  ready ??= sql()`CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`
    .catch(error => { ready = null; throw error })
  await ready
}

export async function getChannelId() {
  try {
    await ensureTable()
    const rows = await sql()`SELECT value FROM app_settings WHERE key = 'channel_id'`
    const value = rows[0]?.value as string | undefined
    return value && isValidChannelId(value) ? value : DEFAULT_CHANNEL_ID
  } catch {
    return DEFAULT_CHANNEL_ID
  }
}

export async function setChannelId(value: string) {
  await ensureTable()
  await sql()`INSERT INTO app_settings (key, value) VALUES ('channel_id', ${value})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`
}

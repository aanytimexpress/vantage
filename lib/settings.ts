import { sql } from "./db";
import { DEFAULT_CHANNEL_ID, isValidChannelId } from "./discord";

export async function getChannelId() {
  try {
    const rows =
      await sql()`SELECT value FROM app_settings WHERE key = 'channel_id'`;
    const value = rows[0]?.value as string | undefined;
    return value && isValidChannelId(value) ? value : DEFAULT_CHANNEL_ID;
  } catch {
    return DEFAULT_CHANNEL_ID;
  }
}

export async function setChannelId(value: string) {
  const trimmed = value.trim();
  if (!isValidChannelId(trimmed))
    throw new Error("The channel ID is not a 17-20 digit number.");
  await sql()`INSERT INTO app_settings (key, value) VALUES ('channel_id', ${value})
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}

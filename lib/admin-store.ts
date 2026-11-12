import { sql } from "./db";

export async function listSavedScans() {
  await sql()`CREATE TABLE IF NOT EXISTS team_scans (
    channel_id text NOT NULL, year int NOT NULL, month int NOT NULL,
    saved_at timestamptz NOT NULL DEFAULT now(), inspected int NOT NULL, complete boolean NOT NULL,
    members jsonb NOT NULL, PRIMARY KEY (channel_id, year, month))`;
  const rows =
    await sql()`SELECT channel_id, year, month, saved_at, inspected, complete, jsonb_array_length(members) AS member_count FROM team_scans ORDER BY year DESC, month DESC`;
  return rows.map((row) => ({
    channelId: row.channel_id as string,
    year: row.year as number,
    month: row.month as number,
    savedAt: new Date(row.saved_at as string).toISOString(),
    inspected: row.inspected as number,
    complete: row.complete as boolean,
  }));
}

export async function deleteSavedScan(
  channelId: string,
  year: number,
  month: number,
) {
  await sql()`DELETE FROM team_scans WHERE channel_id = ${channelId} AND year = ${year} AND month = ${month}`;
}

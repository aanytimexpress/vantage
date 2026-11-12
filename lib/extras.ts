import { sql } from "./db";

// Extra tables for live presence, the activity log, report fixes and profile links.
let ready: Promise<unknown> | null = null;
export async function ensureExtras() {
  ready ??= (async () => {
    await sql()`CREATE TABLE IF NOT EXISTS presence (key text PRIMARY KEY, user_id int, last_seen timestamptz NOT NULL DEFAULT now(), page text)`;
    await sql()`CREATE TABLE IF NOT EXISTS activity_log (id serial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), actor_id int, actor_name text, action text NOT NULL, detail text)`;
    await sql()`CREATE TABLE IF NOT EXISTS report_fixes (
      channel_id text NOT NULL, year int NOT NULL, month int NOT NULL, employee text NOT NULL, message_id text NOT NULL,
      status text NOT NULL, time_in text, time_out text, by_name text, at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (channel_id, year, month, employee, message_id))`;
    await sql()`ALTER TABLE app_users ADD COLUMN IF NOT EXISTS avatar_url text`;
    await sql()`ALTER TABLE app_users ADD COLUMN IF NOT EXISTS member_name text`;
  })().catch((error) => {
    ready = null;
    throw error;
  });
  await ready;
}

// ---------- Live presence ----------
export type OnlineUser = {
  id: number;
  name: string;
  role: string;
  avatarUrl: string | null;
  page: string | null;
};
export async function touchPresence(
  key: string,
  userId: number | null,
  page: string,
) {
  await ensureExtras();
  await sql()`INSERT INTO presence (key, user_id, last_seen, page) VALUES (${key}, ${userId}, now(), ${page})
    ON CONFLICT (key) DO UPDATE SET user_id = EXCLUDED.user_id, last_seen = now(), page = EXCLUDED.page`;
  if (Math.random() < 0.05)
    await sql()`DELETE FROM presence WHERE last_seen < now() - interval '1 day'`;
}
export async function listOnline(): Promise<{
  users: OnlineUser[];
  guests: number;
}> {
  await ensureExtras();
  const rows =
    await sql()`SELECT p.key, p.user_id, p.page, u.name, u.role, u.avatar_url FROM presence p LEFT JOIN app_users u ON u.id = p.user_id
    WHERE p.last_seen > now() - interval '70 seconds' AND (u.status IS NULL OR u.status = 'active') ORDER BY p.last_seen DESC`;
  const seen = new Set<number>();
  const users: OnlineUser[] = [];
  let guests = 0;
  for (const row of rows) {
    if (row.user_id && row.name) {
      if (seen.has(row.user_id as number)) continue;
      seen.add(row.user_id as number);
      users.push({
        id: row.user_id as number,
        name: row.name as string,
        role: row.role as string,
        avatarUrl: (row.avatar_url as string) ?? null,
        page: (row.page as string) ?? null,
      });
    } else guests += 1;
  }
  return { users, guests };
}

// ---------- Activity log ----------
export async function logActivity(
  actor: { id: number; name: string } | null,
  action: string,
  detail = "",
) {
  try {
    await ensureExtras();
    await sql()`INSERT INTO activity_log (actor_id, actor_name, action, detail) VALUES (${actor?.id ?? null}, ${actor?.name ?? "System"}, ${action}, ${detail.slice(0, 300)})`;
  } catch (error) {
    console.error("Writing the activity log failed", error);
  }
}
export async function listActivity(limit = 200) {
  await ensureExtras();
  const rows =
    await sql()`SELECT id, at, actor_name, action, detail FROM activity_log ORDER BY at DESC LIMIT ${limit}`;
  return rows.map((row) => ({
    id: row.id as number,
    at: new Date(row.at as string).toISOString(),
    actor: row.actor_name as string,
    action: row.action as string,
    detail: (row.detail as string) ?? "",
  }));
}

// ---------- Avatars and team links ----------
export async function setAvatar(userId: number, url: string | null) {
  await ensureExtras();
  await sql()`UPDATE app_users SET avatar_url = ${url} WHERE id = ${userId}`;
}
export async function getProfileExtras(userId: number) {
  await ensureExtras();
  const rows =
    await sql()`SELECT avatar_url, member_name FROM app_users WHERE id = ${userId}`;
  return {
    avatarUrl: (rows[0]?.avatar_url as string) ?? null,
    memberName: (rows[0]?.member_name as string) ?? null,
  };
}
export async function listProfileExtras() {
  await ensureExtras();
  const rows = await sql()`SELECT id, avatar_url, member_name FROM app_users`;
  return new Map(
    rows.map((row) => [
      row.id as number,
      {
        avatarUrl: (row.avatar_url as string) ?? null,
        memberName: (row.member_name as string) ?? null,
      },
    ]),
  );
}
export async function setMemberLink(userId: number, memberName: string | null) {
  await ensureExtras();
  await sql()`UPDATE app_users SET member_name = ${memberName} WHERE id = ${userId}`;
}

// ---------- Report fixes (admins correcting "needs review" reports) ----------
type Fix = {
  employee: string;
  messageId: string;
  status: "accepted" | "rejected";
  in: string | null;
  out: string | null;
  by: string;
};
type Report = {
  date: string;
  in: string;
  out: string;
  duration: string;
  note: string;
  status: "accepted" | "review";
  messageId?: string;
  sourceUrl?: string;
  fixed?: boolean;
};
type Member = { employee: string; reports: Report[] };

export async function getFixes(
  channelId: string,
  year: number,
  month: number,
): Promise<Fix[]> {
  await ensureExtras();
  const rows =
    await sql()`SELECT employee, message_id, status, time_in, time_out, by_name FROM report_fixes WHERE channel_id = ${channelId} AND year = ${year} AND month = ${month}`;
  return rows.map((row) => ({
    employee: row.employee as string,
    messageId: row.message_id as string,
    status: row.status as Fix["status"],
    in: (row.time_in as string) ?? null,
    out: (row.time_out as string) ?? null,
    by: (row.by_name as string) ?? "",
  }));
}
export async function saveFix(
  channelId: string,
  year: number,
  month: number,
  fix: Fix,
) {
  await ensureExtras();
  await sql()`INSERT INTO report_fixes (channel_id, year, month, employee, message_id, status, time_in, time_out, by_name)
    VALUES (${channelId}, ${year}, ${month}, ${fix.employee}, ${fix.messageId}, ${fix.status}, ${fix.in}, ${fix.out}, ${fix.by})
    ON CONFLICT (channel_id, year, month, employee, message_id) DO UPDATE SET status = EXCLUDED.status, time_in = EXCLUDED.time_in, time_out = EXCLUDED.time_out, by_name = EXCLUDED.by_name, at = now()`;
}
export async function removeFix(
  channelId: string,
  year: number,
  month: number,
  employee: string,
  messageId: string,
) {
  await ensureExtras();
  await sql()`DELETE FROM report_fixes WHERE channel_id = ${channelId} AND year = ${year} AND month = ${month} AND employee = ${employee} AND message_id = ${messageId}`;
}

const toMin = (value: string) => {
  const m = value.match(/^(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
export function applyFixes<T>(members: T, fixes: Fix[]): T {
  if (!Array.isArray(members) || !fixes.length) return members;
  return (members as Member[]).map((member) => ({
    ...member,
    reports: member.reports.flatMap((report) => {
      const fix = fixes.find(
        (f) =>
          f.employee === member.employee && f.messageId === report.messageId,
      );
      if (!fix) return [report];
      if (fix.status === "rejected") return [];
      const start = toMin(fix.in ?? ""),
        end = toMin(fix.out ?? "");
      if (start === null || end === null) return [report];
      const minutes = (end - start + 1440) % 1440;
      return [
        {
          ...report,
          in: fix.in!,
          out: fix.out!,
          duration: `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`,
          status: "accepted" as const,
          note: `Fixed by ${fix.by}`,
          fixed: true,
        },
      ];
    }),
  })) as T;
}

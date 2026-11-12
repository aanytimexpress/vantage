import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { currentUser, isAdmin } from "@/lib/session";
import { ensureSoftwareTables } from "@/lib/software";

// Download statistics. A "download" here means the person was sent to the file after it was checked;
// whether the browser finished saving it can't be seen from the website, so it is labelled "started".
export async function GET() {
  const me = await currentUser();
  if (!me || !isAdmin(me.role))
    return NextResponse.json({ error: "Admins only." }, { status: 403 });
  await ensureSoftwareTables();
  const db = sql();
  const [totals, daily, monthly, top, byCategory, recent] = await Promise.all([
    db`SELECT count(*) FILTER (WHERE kind = 'drive')::int AS files, count(*) FILTER (WHERE kind = 'official')::int AS official,
count(DISTINCT (user_hash, item_id, date_trunc('day', created_at))) FILTER (WHERE kind = 'drive')::int AS unique_files,
count(*) FILTER (WHERE created_at > now() - interval '1 day')::int AS today, count(DISTINCT user_hash)::int AS people FROM software_download_events`,
    db`SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'Asia/Dhaka'), 'YYYY-MM-DD') AS day, count(*) FILTER (WHERE kind = 'drive')::int AS files, count(*) FILTER (WHERE kind = 'official')::int AS official
FROM software_download_events WHERE created_at > now() - interval '30 days' GROUP BY 1 ORDER BY 1`,
    db`SELECT to_char(date_trunc('month', created_at AT TIME ZONE 'Asia/Dhaka'), 'YYYY-MM') AS month, count(*)::int AS n FROM software_download_events
WHERE created_at > now() - interval '12 months' GROUP BY 1 ORDER BY 1`,
    db`SELECT i.name, i.slug, count(e.*)::int AS n FROM software_download_events e JOIN software_items i ON i.id = e.item_id GROUP BY i.id ORDER BY n DESC LIMIT 10`,
    db`SELECT coalesce(c.name, 'Uncategorised') AS name, count(e.*)::int AS n FROM software_download_events e JOIN software_items i ON i.id = e.item_id
LEFT JOIN software_categories c ON c.id = i.category_id GROUP BY 1 ORDER BY n DESC`,
    db`SELECT i.name, e.kind, v.label, v.os, e.created_at FROM software_download_events e JOIN software_items i ON i.id = e.item_id
LEFT JOIN software_variants v ON v.id = e.variant_id ORDER BY e.created_at DESC LIMIT 20`,
  ]);
  return NextResponse.json({
    totals: totals[0],
    daily,
    monthly,
    top,
    byCategory,
    recent: recent.map((r) => ({
      ...r,
      created_at: new Date(r.created_at as string).toISOString(),
    })),
  });
}
export const dynamic = "force-dynamic";

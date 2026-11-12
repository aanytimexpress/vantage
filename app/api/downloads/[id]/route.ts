import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { downloadUrl } from "@/lib/drive";
import { currentUser, isAdmin } from "@/lib/session";
import { checkVariant } from "@/lib/software-check";
import { ensureSoftwareTables, toVariant, userHash } from "@/lib/software";

const PER_HOUR = 30;

// Starts a download. The file is checked in Google Drive first; then the browser is sent straight
// to Google's download address, so large files never pass through this server.
// Official links (paid software like Adobe) just open the developer's page.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const back = (slug: string, reason: string) =>
    NextResponse.redirect(
      new URL(`/software-library/${slug}?download=${reason}`, request.url),
      303,
    );
  const me = await currentUser();
  if (!me)
    return NextResponse.redirect(
      new URL(
        `/login?next=${encodeURIComponent(new URL(request.url).pathname)}`,
        request.url,
      ),
      303,
    );
  await ensureSoftwareTables();
  const rows =
    await sql()`SELECT v.*, i.slug, i.status AS item_status FROM software_variants v JOIN software_items i ON i.id = v.item_id WHERE v.id = ${Number(id) || 0}`;
  if (!rows[0])
    return NextResponse.json(
      { error: "This download was not found." },
      { status: 404 },
    );
  const v = toVariant(rows[0]),
    slug = rows[0].slug as string;
  if (rows[0].item_status !== "published" && !isAdmin(me.role))
    return NextResponse.json(
      { error: "This download was not found." },
      { status: 404 },
    );

  const who = userHash(me.id);
  const recent =
    await sql()`SELECT count(*)::int AS n FROM software_download_events WHERE user_hash = ${who} AND created_at > now() - interval '1 hour'`;
  if ((recent[0]?.n as number) >= PER_HOUR) return back(slug, "limit");

  if (v.kind === "external") {
    if (!/^https:\/\//.test(v.externalUrl)) return back(slug, "unavailable");
    await sql()`INSERT INTO software_download_events (item_id, variant_id, user_hash, kind) VALUES (${v.itemId}, ${v.id}, ${who}, 'official')`;
    return NextResponse.redirect(v.externalUrl, 303);
  }
  if (!v.driveFileId) return back(slug, "unavailable");
  // Re-check at most every 10 minutes; a recent good check is trusted to keep downloads fast.
  const fresh =
    v.availability === "ok" &&
    v.checkedAt &&
    Date.now() - new Date(v.checkedAt).getTime() < 10 * 60_000;
  if (!fresh) {
    const result = await checkVariant(v.id, v.driveFileId);
    if (result.availability !== "ok")
      return back(
        slug,
        result.availability === "error" &&
          /busy|quota|time/i.test(result.message)
          ? "busy"
          : "unavailable",
      );
  }
  await sql()`INSERT INTO software_download_events (item_id, variant_id, user_hash, kind) VALUES (${v.itemId}, ${v.id}, ${who}, 'drive')`;
  await sql()`UPDATE software_items SET downloads = downloads + 1 WHERE id = ${v.itemId}`;
  return NextResponse.redirect(downloadUrl(v.driveFileId), 303);
}
export const dynamic = "force-dynamic";

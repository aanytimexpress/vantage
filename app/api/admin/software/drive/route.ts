import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import {
  disconnectDrive,
  driveRedirectUri,
  driveStatus,
  DriveError,
  getFile,
  listFolder,
  parseDriveId,
  setRootFolder,
} from "@/lib/drive";
import { logActivity } from "@/lib/extras";
import { currentUser, isAdmin } from "@/lib/session";
import { checkVariant } from "@/lib/software-check";
import { ensureSoftwareTables } from "@/lib/software";

async function admin() {
  const me = await currentUser();
  return me && isAdmin(me.role) ? me : null;
}
const fail = (error: unknown) =>
  NextResponse.json(
    {
      error:
        error instanceof Error ? error.message : "Google Drive request failed.",
    },
    {
      status:
        error instanceof DriveError
          ? error.status >= 400 && error.status < 600
            ? error.status
            : 502
          : 500,
    },
  );

// Drive connection status, and browsing/searching files for the file picker.
export async function GET(request: Request) {
  if (!(await admin()))
    return NextResponse.json({ error: "Admins only." }, { status: 403 });
  const u = new URL(request.url).searchParams;
  const status = await driveStatus();
  if (!u.has("folder") && !u.has("q"))
    return NextResponse.json({
      status,
      redirectUri: driveRedirectUri(new URL(request.url).origin),
    });
  try {
    const folder =
      parseDriveId(u.get("folder") ?? "") || status.rootFolderId || "";
    const result = await listFolder(
      folder,
      (u.get("q") ?? "").slice(0, 80),
      u.get("page") ?? "",
    );
    const crumb = folder ? await getFile(folder).catch(() => null) : null;
    return NextResponse.json({
      status,
      folder: crumb
        ? { id: crumb.id, name: crumb.name, parent: crumb.parents[0] ?? "" }
        : { id: "", name: "My Drive", parent: "" },
      ...result,
    });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  const me = await admin();
  if (!me) return NextResponse.json({ error: "Admins only." }, { status: 403 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    if (b.action === "set-folder") {
      const id = parseDriveId(String(b.folder ?? ""));
      if (!id) {
        await setRootFolder("", "");
        return NextResponse.json({ ok: true, status: await driveStatus() });
      }
      const f = await getFile(id);
      if (!f.isFolder)
        return NextResponse.json(
          { error: "That link is a file, not a folder." },
          { status: 400 },
        );
      await setRootFolder(f.id, f.name);
      await logActivity(me, "Set Software Library Drive folder", f.name);
      return NextResponse.json({ ok: true, status: await driveStatus() });
    }
    if (b.action === "disconnect") {
      if (me.role !== "super_admin")
        return NextResponse.json(
          { error: "Only the super admin can disconnect Google Drive." },
          { status: 403 },
        );
      await disconnectDrive();
      await logActivity(me, "Disconnected Google Drive", "");
      return NextResponse.json({ ok: true, status: await driveStatus() });
    }
    if (b.action === "inspect") {
      // Used by the "paste a link" box: shows the file before it is attached to a listing.
      const id = parseDriveId(String(b.file ?? ""));
      if (!id)
        return NextResponse.json(
          { error: "Paste a Google Drive file link or ID." },
          { status: 400 },
        );
      return NextResponse.json({ file: await getFile(id) });
    }
    if (b.action === "check") {
      // Re-checks one download option, or every Drive download in the library (refresh all).
      await ensureSoftwareTables();
      const rows = b.variantId
        ? await sql()`SELECT id, drive_file_id FROM software_variants WHERE id = ${Number(b.variantId) || 0} AND kind = 'drive'`
        : await sql()`SELECT id, drive_file_id FROM software_variants WHERE kind = 'drive' AND drive_file_id <> '' ORDER BY checked_at NULLS FIRST LIMIT 40`;
      const results = [];
      for (const r of rows)
        results.push({
          id: r.id,
          ...(await checkVariant(r.id as number, r.drive_file_id as string)),
          file: undefined,
        });
      return NextResponse.json({ ok: true, results });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return fail(error);
  }
}
export const dynamic = "force-dynamic";
export const maxDuration = 60;

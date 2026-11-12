import { NextResponse } from "next/server";
import { deleteSavedScan, listSavedScans } from "@/lib/admin-store";
import { logActivity } from "@/lib/extras";
import { currentUser, isAdmin } from "@/lib/session";

export async function GET() {
  const me = await currentUser();
  if (!me || !isAdmin(me.role))
    return NextResponse.json({ error: "Admins only." }, { status: 403 });
  return NextResponse.json({ scans: await listSavedScans() });
}

export async function DELETE(request: Request) {
  const me = await currentUser();
  if (!me || !isAdmin(me.role))
    return NextResponse.json({ error: "Admins only." }, { status: 403 });
  const params = new URL(request.url).searchParams;
  const channelId = params.get("channelId") ?? "";
  const year = Number(params.get("year"));
  const month = Number(params.get("month"));
  if (
    !/^\d{17,20}$/.test(channelId) ||
    !Number.isInteger(year) ||
    !Number.isInteger(month)
  )
    return NextResponse.json({ error: "Pick a saved scan." }, { status: 400 });
  await deleteSavedScan(channelId, year, month);
  await logActivity(me, "Deleted a saved scan", `${month + 1}/${year}`);
  return NextResponse.json({ ok: true });
}
export const dynamic = "force-dynamic";

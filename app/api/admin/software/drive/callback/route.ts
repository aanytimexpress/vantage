import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { finishDriveAuth } from "@/lib/drive";
import { logActivity } from "@/lib/extras";
import { currentUser } from "@/lib/session";

// Google sends the super admin back here after they allow Drive access.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = new URL("/admin/software-library?tab=drive", request.url);
  const jar = await cookies();
  const expected = jar.get("dx_drive_state")?.value;
  jar.delete("dx_drive_state");
  const me = await currentUser();
  try {
    if (me?.role !== "super_admin")
      throw new Error("Only the super admin can connect Google Drive.");
    if (url.searchParams.get("error"))
      throw new Error("Google Drive access was not allowed.");
    if (!expected || url.searchParams.get("state") !== expected)
      throw new Error(
        "The sign-in took too long or was opened twice. Try connecting again.",
      );
    await finishDriveAuth(url.searchParams.get("code") ?? "", url.origin);
    await logActivity(me, "Connected Google Drive", "");
    back.searchParams.set("drive", "connected");
  } catch (error) {
    back.searchParams.set(
      "drive",
      error instanceof Error
        ? error.message
        : "Google Drive connection failed.",
    );
  }
  return NextResponse.redirect(back);
}
export const dynamic = "force-dynamic";

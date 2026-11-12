import { NextResponse } from "next/server";
import { startDriveAuth } from "@/lib/drive";
import { currentUser } from "@/lib/session";

// Sends the super admin to Google to allow read-only access to their Drive.
export async function GET(request: Request) {
  const me = await currentUser();
  const back = new URL("/admin/software-library?tab=drive", request.url);
  if (me?.role !== "super_admin") {
    back.searchParams.set(
      "drive",
      "Only the super admin can connect Google Drive.",
    );
    return NextResponse.redirect(back);
  }
  try {
    const { url, state } = startDriveAuth(new URL(request.url).origin);
    const res = NextResponse.redirect(url);
    res.cookies.set("dx_drive_state", state, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 600,
    });
    return res;
  } catch (error) {
    back.searchParams.set(
      "drive",
      error instanceof Error
        ? error.message
        : "Could not start Google sign-in.",
    );
    return NextResponse.redirect(back);
  }
}
export const dynamic = "force-dynamic";

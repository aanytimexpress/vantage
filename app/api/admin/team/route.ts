import { NextResponse } from "next/server";
import { logActivity } from "@/lib/extras";
import { currentUser, isAdmin } from "@/lib/session";
import { cleanRoster, getRoster, saveRoster } from "@/lib/site";

// The team list used for scanning Discord. Admins can see it; only the super admin can change it.
export async function GET() {
  const me = await currentUser();
  if (!me || !isAdmin(me.role))
    return NextResponse.json({ error: "Admins only." }, { status: 403 });
  return NextResponse.json({ team: await getRoster() });
}

export async function PUT(request: Request) {
  const me = await currentUser();
  if (me?.role !== "super_admin")
    return NextResponse.json(
      { error: "Only the super admin can change the team." },
      { status: 403 },
    );
  const body = (await request.json().catch(() => ({}))) as { team?: unknown };
  const team = cleanRoster(body.team);
  if (!team.length)
    return NextResponse.json(
      { error: "Keep at least one team member." },
      { status: 400 },
    );
  try {
    await saveRoster(team);
    await logActivity(me, "Changed the team list", `${team.length} members`);
    return NextResponse.json({ team });
  } catch (error) {
    console.error("Saving the team failed", error);
    return NextResponse.json(
      { error: "The team couldn’t be saved." },
      { status: 500 },
    );
  }
}
export const dynamic = "force-dynamic";

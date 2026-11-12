import { NextResponse } from "next/server";
import { listActivity } from "@/lib/extras";
import { currentUser, isAdmin } from "@/lib/session";

export async function GET() {
  const me = await currentUser();
  if (!me || !isAdmin(me.role))
    return NextResponse.json({ error: "Admins only." }, { status: 403 });
  return NextResponse.json({ activity: await listActivity() });
}
export const dynamic = "force-dynamic";

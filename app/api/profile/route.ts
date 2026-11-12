import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getProfileExtras, logActivity } from "@/lib/extras";
import { signInMethods } from "@/lib/profile";
import { currentUser, endSession } from "@/lib/session";
import { sbAdminDelete } from "@/lib/supabase-auth";
import { deleteUser, supabaseIdFor } from "@/lib/users";

// The signed-in person's own account.
export async function GET() {
  const me = await currentUser();
  if (!me)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const [methods, extras] = await Promise.all([
    signInMethods(await supabaseIdFor(me.id)),
    getProfileExtras(me.id).catch(() => ({
      avatarUrl: null,
      memberName: null,
    })),
  ]);
  return NextResponse.json({ user: { ...me, ...extras }, methods });
}

export async function PATCH(request: Request) {
  const me = await currentUser();
  if (!me)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { name?: string };
  const name = (body.name ?? "").trim().slice(0, 80);
  if (name.length < 2)
    return NextResponse.json(
      { error: "Enter your name (2 or more letters)." },
      { status: 400 },
    );
  await sql()`UPDATE app_users SET name = ${name} WHERE id = ${me.id}`;
  return NextResponse.json({ user: { ...me, name } });
}

// Deletes your own account. The super admin account can't be deleted.
export async function DELETE() {
  const me = await currentUser();
  if (!me)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (me.role === "super_admin")
    return NextResponse.json(
      { error: "The super admin account can’t be deleted." },
      { status: 400 },
    );
  const supabaseId = await supabaseIdFor(me.id);
  await deleteUser(me.id);
  await logActivity(me, "Deleted their own account", me.email);
  if (supabaseId)
    await sbAdminDelete(supabaseId).catch((error) =>
      console.error("Removing the Supabase user failed", error),
    );
  await endSession();
  return NextResponse.json({ ok: true });
}
export const dynamic = "force-dynamic";

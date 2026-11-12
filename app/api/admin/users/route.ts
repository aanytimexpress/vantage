import { NextResponse } from "next/server";
import { readBody, str } from "@/lib/auth-route";
import { sql } from "@/lib/db";
import { listProfileExtras, logActivity, setMemberLink } from "@/lib/extras";
import { currentUser, isAdmin } from "@/lib/session";
import { sbAdminDelete } from "@/lib/supabase-auth";
import {
  AuthError,
  deleteUser,
  ensureUserTables,
  findUserByEmail,
  findUserById,
  isValidEmail,
  listUsers,
  normalizeEmail,
  supabaseIdFor,
  updateUser,
  type Role,
  type User,
} from "@/lib/users";

const fail = (error: unknown) =>
  error instanceof AuthError
    ? NextResponse.json({ error: error.message }, { status: error.status })
    : (console.error("Admin users action failed", error),
      NextResponse.json({ error: "Something went wrong." }, { status: 500 }));

// Admins can see the list; only the super admin can add, change or remove people.
export async function GET() {
  const me = await currentUser();
  if (!me || !isAdmin(me.role))
    return NextResponse.json({ error: "Admins only." }, { status: 403 });
  try {
    const [users, extras] = await Promise.all([
      listUsers(),
      listProfileExtras().catch(() => new Map()),
    ]);
    return NextResponse.json({
      users: users.map((u) => ({
        ...u,
        avatarUrl: extras.get(u.id)?.avatarUrl ?? null,
        memberName: extras.get(u.id)?.memberName ?? null,
      })),
    });
  } catch (error) {
    return fail(error);
  }
}

// Adds a person by email. They sign in with Google using that same email; no password is involved.
export async function POST(request: Request) {
  const me = await currentUser();
  if (me?.role !== "super_admin")
    return NextResponse.json(
      { error: "Only the super admin can add accounts." },
      { status: 403 },
    );
  const body = await readBody(request);
  const email = normalizeEmail(str(body.email));
  const name = str(body.name).trim().slice(0, 80);
  const role = body.role === "admin" ? "admin" : "user";
  if (name.length < 2)
    return NextResponse.json({ error: "Enter a name." }, { status: 400 });
  if (!isValidEmail(email))
    return NextResponse.json(
      { error: "Enter a valid email address." },
      { status: 400 },
    );
  try {
    if (await findUserByEmail(email))
      throw new AuthError(409, "This email already has an account.");
    await ensureUserTables();
    const rows =
      await sql()`INSERT INTO app_users (email, name, role) VALUES (${email}, ${name}, ${role}) RETURNING id`;
    await logActivity(
      me,
      "Added an account",
      `${name} (${email}), ${role === "admin" ? "admin" : "member"}`,
    );
    return NextResponse.json({
      user: await findUserById(rows[0].id as number),
    });
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request) {
  const me = await currentUser();
  if (me?.role !== "super_admin")
    return NextResponse.json(
      { error: "Only the super admin can change accounts." },
      { status: 403 },
    );
  const body = (await request.json().catch(() => ({}))) as {
    id?: number;
    role?: Role;
    status?: User["status"];
    name?: string;
    memberName?: string | null;
  };
  const name =
    typeof body.name === "string" ? body.name.trim().slice(0, 80) : undefined;
  if (
    !body.id ||
    (body.role && !["admin", "user"].includes(body.role)) ||
    (body.status && !["active", "blocked"].includes(body.status)) ||
    (name !== undefined && name.length < 2) ||
    (!body.role &&
      !body.status &&
      name === undefined &&
      body.memberName === undefined)
  ) {
    return NextResponse.json({ error: "Nothing to change." }, { status: 400 });
  }
  try {
    const before = await findUserById(body.id);
    if (body.memberName !== undefined) {
      await setMemberLink(
        body.id,
        body.memberName ? String(body.memberName).slice(0, 80) : null,
      );
      await logActivity(
        me,
        "Linked an account to the team",
        `${before?.name ?? body.id} → ${body.memberName || "nobody"}`,
      );
    }
    if (name !== undefined) {
      if (!(await findUserById(body.id)))
        throw new AuthError(404, "User not found.");
      await sql()`UPDATE app_users SET name = ${name} WHERE id = ${body.id}`;
    }
    if (body.role || body.status)
      await updateUser(body.id, { role: body.role, status: body.status });
    if (name !== undefined)
      await logActivity(me, "Renamed an account", `${before?.name} → ${name}`);
    if (body.role)
      await logActivity(
        me,
        "Changed a role",
        `${before?.name}: ${body.role === "admin" ? "admin" : "member"}`,
      );
    if (body.status)
      await logActivity(
        me,
        body.status === "blocked"
          ? "Blocked an account"
          : "Unblocked an account",
        before?.name ?? "",
      );
    return NextResponse.json({ user: await findUserById(body.id) });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request) {
  const me = await currentUser();
  if (me?.role !== "super_admin")
    return NextResponse.json(
      { error: "Only the super admin can remove accounts." },
      { status: 403 },
    );
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!id)
    return NextResponse.json({ error: "Pick an account." }, { status: 400 });
  try {
    const target = await findUserById(id);
    const supabaseId = await supabaseIdFor(id);
    await deleteUser(id);
    await logActivity(
      me,
      "Removed an account",
      target ? `${target.name} (${target.email})` : String(id),
    );
    if (supabaseId)
      await sbAdminDelete(supabaseId).catch((error) =>
        console.error("Removing the Supabase user failed", error),
      );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { logActivity } from "@/lib/extras";
import { currentUser, isAdmin } from "@/lib/session";
import { ensureSoftwareTables, listCategories, slugify } from "@/lib/software";

const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";
async function admin() {
  const me = await currentUser();
  return me && isAdmin(me.role) ? me : null;
}

// Create, rename, reorder and delete library categories. Deleting a category keeps its software (uncategorised).
export async function POST(request: Request) {
  const me = await admin();
  if (!me) return NextResponse.json({ error: "Admins only." }, { status: 403 });
  await ensureSoftwareTables();
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const db = sql();
  if (b.action === "reorder" && Array.isArray(b.ids)) {
    for (const [i, id] of (b.ids as unknown[]).entries())
      await db`UPDATE software_categories SET sort = ${i} WHERE id = ${Number(id) || 0}`;
    return NextResponse.json({
      ok: true,
      categories: await listCategories(false),
    });
  }
  if (b.action === "delete") {
    const rows =
      await db`DELETE FROM software_categories WHERE id = ${Number(b.id) || 0} RETURNING name`;
    if (rows[0])
      await logActivity(me, "Deleted software category", String(rows[0].name));
    return NextResponse.json({
      ok: true,
      categories: await listCategories(false),
    });
  }
  const name = text(b.name, 60);
  if (!name)
    return NextResponse.json(
      { error: "Give the category a name." },
      { status: 400 },
    );
  const slug = slugify(text(b.slug, 60) || name);
  const icon = /^[A-Za-z0-9]{2,40}$/.test(text(b.icon, 40))
    ? text(b.icon, 40)
    : "Package";
  const id = Number(b.id) || 0;
  const clash =
    await db`SELECT id FROM software_categories WHERE slug = ${slug} AND id <> ${id}`;
  if (clash.length)
    return NextResponse.json(
      { error: `The address “${slug}” is already used by another category.` },
      { status: 409 },
    );
  if (id)
    await db`UPDATE software_categories SET name = ${name}, slug = ${slug}, description = ${text(b.description, 200)}, icon = ${icon} WHERE id = ${id}`;
  else
    await db`INSERT INTO software_categories (name, slug, description, icon, sort) VALUES (${name}, ${slug}, ${text(b.description, 200)}, ${icon}, (SELECT coalesce(max(sort), 0) + 1 FROM software_categories))`;
  await logActivity(
    me,
    id ? "Updated software category" : "Added software category",
    name,
  );
  return NextResponse.json({
    ok: true,
    categories: await listCategories(false),
  });
}
export const dynamic = "force-dynamic";

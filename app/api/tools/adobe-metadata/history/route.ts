import { NextResponse } from "next/server";
import { ensureAiTables } from "@/lib/ai";
import { sql } from "@/lib/db";
import { currentUser } from "@/lib/session";

// Your own saved metadata (newest first). Nobody can read or delete another person's history.
export async function GET() {
  const me = await currentUser();
  if (!me)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  await ensureAiTables();
  const rows =
    await sql()`SELECT id, filename, title, keywords, template_type, created_at FROM metadata_generations
WHERE user_id = ${me.id} AND status = 'done' AND mode = 'all' ORDER BY created_at DESC LIMIT 300`;
  return NextResponse.json({
    items: rows.map((r) => ({
      id: Number(r.id),
      filename: r.filename,
      title: r.title ?? "",
      keywords: JSON.parse((r.keywords as string) || "[]"),
      templateType: r.template_type ?? "",
      createdAt: new Date(r.created_at as string).toISOString(),
    })),
  });
}

export async function DELETE(request: Request) {
  const me = await currentUser();
  if (!me)
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  await ensureAiTables();
  const id = new URL(request.url).searchParams.get("id");
  if (id === "all")
    await sql()`DELETE FROM metadata_generations WHERE user_id = ${me.id}`;
  else if (id && /^\d+$/.test(id))
    await sql()`DELETE FROM metadata_generations WHERE user_id = ${me.id} AND id = ${Number(id)}`;
  else return NextResponse.json({ error: "Pick an item." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
export const dynamic = "force-dynamic";

import { sql } from "@/lib/db";
import { ensureSoftwareTables } from "@/lib/software";

// Serves a software icon or screenshot (stored in the database as small WebP/PNG/JPEG images).
// URLs carry ?v=<updated time>, so they can be cached for a long time.
export async function GET(request: Request) {
  const u = new URL(request.url).searchParams;
  const id = Number(u.get("id")),
    n = u.get("n") ?? "icon";
  if (!Number.isInteger(id) || id < 1 || !/^(icon|[0-9])$/.test(n))
    return new Response("Not found", { status: 404 });
  await ensureSoftwareTables();
  const rows =
    n === "icon"
      ? await sql()`SELECT icon AS data, status FROM software_items WHERE id = ${id}`
      : await sql()`SELECT screenshots->>(${Number(n)}::int) AS data, status FROM software_items WHERE id = ${id}`;
  const data = rows[0]?.data as string | null;
  const m = data?.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
  if (!m) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(m[2], "base64"), {
    headers: {
      "Content-Type": m[1],
      "Cache-Control":
        rows[0].status === "published"
          ? "public, max-age=31536000, immutable"
          : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
export const dynamic = "force-dynamic";

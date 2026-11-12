import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { parseDriveId } from "@/lib/drive";
import { logActivity } from "@/lib/extras";
import { currentUser, isAdmin } from "@/lib/session";
import { checkVariant } from "@/lib/software-check";
import {
  ARCH_LIST,
  ensureSoftwareTables,
  ITEM_COLUMNS,
  LICENSES,
  listCategories,
  OS_LIST,
  safeUrl,
  slugify,
  toItem,
  TYPES,
  VERIFICATION,
  variantsFor,
} from "@/lib/software";

const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";
const pick = <T extends readonly string[]>(
  list: T,
  v: unknown,
  d: T[number],
) => ((list as readonly string[]).includes(v as string) ? (v as T[number]) : d);
const IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_ICON = 200_000,
  MAX_SHOT = 900_000,
  MAX_SHOTS = 6;

async function admin() {
  const me = await currentUser();
  return me && isAdmin(me.role) ? me : null;
}

// Everything the admin screen needs: all listings (drafts too) with their download options.
export async function GET() {
  if (!(await admin()))
    return NextResponse.json({ error: "Admins only." }, { status: 403 });
  await ensureSoftwareTables();
  const db = sql();
  const items = (
    await db`SELECT ${db.unsafe(ITEM_COLUMNS)} FROM software_items i ORDER BY i.updated_at DESC`
  ).map(toItem);
  const variants = await variantsFor(items.map((i) => i.id));
  return NextResponse.json({
    items: items.map((i) => ({ ...i, variants: variants.get(i.id) ?? [] })),
    categories: await listCategories(false),
    options: {
      licenses: LICENSES,
      verification: VERIFICATION,
      os: OS_LIST,
      arch: ARCH_LIST,
      types: TYPES,
    },
  });
}

type VariantIn = {
  id?: number;
  label?: string;
  os?: string;
  arch?: string;
  version?: string;
  kind?: string;
  driveFileId?: string;
  externalUrl?: string;
};
type VariantClean = {
  id?: number;
  label: string;
  os: string;
  arch: string;
  version: string;
  kind: "drive" | "external";
  driveFileId: string;
  externalUrl: string;
};

async function save(request: Request, mode: "create" | "update") {
  const me = await admin();
  if (!me) return NextResponse.json({ error: "Admins only." }, { status: 403 });
  await ensureSoftwareTables();
  const db = sql();
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const id = Number(b.id) || 0;
  const current =
    mode === "update"
      ? (
          await db`SELECT id, icon, screenshots FROM software_items WHERE id = ${id}`
        )[0]
      : null;
  if (mode === "update" && !current)
    return NextResponse.json(
      { error: "That listing no longer exists." },
      { status: 404 },
    );

  const name = text(b.name, 120);
  if (!name)
    return NextResponse.json(
      { error: "Give the software a name." },
      { status: 400 },
    );
  const slug = slugify(text(b.slug, 80) || name);
  if (!slug)
    return NextResponse.json(
      { error: "The address (slug) needs at least one letter or number." },
      { status: 400 },
    );
  const taken =
    await db`SELECT id FROM software_items WHERE slug = ${slug} AND id <> ${id}`;
  if (taken.length)
    return NextResponse.json(
      { error: `The address “${slug}” is already used by another listing.` },
      { status: 409 },
    );
  const website = safeUrl(b.website);
  if (text(b.website, 500) && !website)
    return NextResponse.json(
      { error: "The official website must be a full https:// link." },
      { status: 400 },
    );
  const categoryId = Number(b.categoryId) || null;
  const license = pick(LICENSES, b.license, "Freeware");
  const status = b.status === "published" ? "published" : "draft";

  // Images: a new data URL, "keep" for the current one, or nothing to remove it.
  let icon: string | null = current ? (current.icon as string | null) : null;
  if (b.icon === null || b.icon === "") icon = null;
  else if (typeof b.icon === "string" && b.icon !== "keep") {
    if (!IMAGE.test(b.icon) || b.icon.length > MAX_ICON)
      return NextResponse.json(
        { error: "The icon must be a PNG, JPG or WebP image under 150 KB." },
        { status: 400 },
      );
    icon = b.icon;
  }
  const oldShots = (current?.screenshots as string[] | undefined) ?? [];
  const shots: string[] = [];
  for (const s of Array.isArray(b.screenshots)
    ? b.screenshots.slice(0, MAX_SHOTS)
    : []) {
    if (typeof s !== "string") continue;
    const keep = s.match(/^keep:(\d)$/);
    if (keep) {
      if (oldShots[Number(keep[1])]) shots.push(oldShots[Number(keep[1])]);
      continue;
    }
    if (!IMAGE.test(s) || s.length > MAX_SHOT)
      return NextResponse.json(
        {
          error:
            "Each screenshot must be a PNG, JPG or WebP image under 650 KB.",
        },
        { status: 400 },
      );
    shots.push(s);
  }

  // Download options. Commercial software should use the official link, not a file.
  const variants: VariantClean[] = [];
  for (const v of (Array.isArray(b.variants) ? b.variants : []).slice(
    0,
    12,
  ) as VariantIn[]) {
    const kind = v.kind === "external" ? "external" : "drive";
    const driveFileId =
      kind === "drive" ? parseDriveId(text(v.driveFileId, 300)) : "";
    const externalUrl = kind === "external" ? safeUrl(v.externalUrl) : "";
    if (kind === "drive" && !driveFileId)
      return NextResponse.json(
        {
          error:
            "Each Google Drive download needs a file (pick one or paste its link or ID).",
        },
        { status: 400 },
      );
    if (kind === "external" && !externalUrl)
      return NextResponse.json(
        {
          error: "Each official download link must be a full https:// address.",
        },
        { status: 400 },
      );
    variants.push({
      id: Number(v.id) || undefined,
      label: text(v.label, 80),
      os: pick(OS_LIST, v.os, "Windows"),
      arch: pick(ARCH_LIST, v.arch, "64-bit"),
      version: text(v.version, 40),
      kind,
      driveFileId,
      externalUrl,
    });
  }
  if (status === "published" && !variants.length)
    return NextResponse.json(
      {
        error:
          "Add at least one download (a Drive file or an official link) before publishing.",
      },
      { status: 400 },
    );
  if (
    status === "published" &&
    license === "Paid Software" &&
    variants.some((v) => v.kind === "drive") &&
    b.redistributionOk !== true
  )
    return NextResponse.json(
      {
        error:
          "Paid software can only be shared as a file if you have the right to redistribute it. Use the official download link, or confirm your redistribution rights.",
        code: "rights",
      },
      { status: 400 },
    );

  const f = {
    name,
    slug,
    shortDesc: text(b.shortDesc, 200),
    description: text(b.description, 8000),
    type: pick(TYPES, b.type, "Application"),
    version: text(b.version, 40),
    developer: text(b.developer, 120),
    website,
    license,
    verification: pick(VERIFICATION, b.verification, "Not Verified"),
    sourceNote: text(b.sourceNote, 500),
    verifiedAt: /^\d{4}-\d{2}-\d{2}$/.test(text(b.verifiedAt, 10))
      ? text(b.verifiedAt, 10)
      : null,
    requirements: text(b.requirements, 4000),
    installSteps: text(b.installSteps, 6000),
    changelog: text(b.changelog, 8000),
    featured: Boolean(b.featured),
  };
  let itemId = id;
  if (mode === "create") {
    const rows =
      await db`INSERT INTO software_items (slug, name, short_desc, description, category_id, type, version, developer, website, license, verification, source_note, verified_at,
requirements, install_steps, changelog, icon, screenshots, featured, status, created_by)
VALUES (${f.slug}, ${f.name}, ${f.shortDesc}, ${f.description}, ${categoryId}, ${f.type}, ${f.version}, ${f.developer}, ${f.website}, ${f.license}, ${f.verification}, ${f.sourceNote}, ${f.verifiedAt},
${f.requirements}, ${f.installSteps}, ${f.changelog}, ${icon}, ${JSON.stringify(shots)}::jsonb, ${f.featured}, ${f.status}, ${me.id}) RETURNING id`;
    itemId = rows[0].id as number;
  } else {
    await db`UPDATE software_items SET slug = ${f.slug}, name = ${f.name}, short_desc = ${f.shortDesc}, description = ${f.description}, category_id = ${categoryId}, type = ${f.type},
version = ${f.version}, developer = ${f.developer}, website = ${f.website}, license = ${f.license}, verification = ${f.verification}, source_note = ${f.sourceNote},
verified_at = ${f.verifiedAt}, requirements = ${f.requirements}, install_steps = ${f.installSteps}, changelog = ${f.changelog}, icon = ${icon},
screenshots = ${JSON.stringify(shots)}::jsonb, featured = ${f.featured}, status = ${status}, updated_at = now() WHERE id = ${itemId}`;
  }

  // Sync download options: update kept ones, add new ones, remove the rest. Drive files are never deleted.
  const existing =
    await db`SELECT id, drive_file_id FROM software_variants WHERE item_id = ${itemId}`;
  const keepIds = new Set<number>();
  const toCheck: { id: number; fileId: string }[] = [];
  for (const [sort, v] of variants.entries()) {
    const old = v.id ? existing.find((e) => e.id === v.id) : undefined;
    if (old) {
      keepIds.add(old.id as number);
      await db`UPDATE software_variants SET label = ${v.label}, os = ${v.os}, arch = ${v.arch}, version = ${v.version}, kind = ${v.kind}, drive_file_id = ${v.driveFileId},
external_url = ${v.externalUrl}, sort = ${sort}${db.unsafe(old.drive_file_id !== v.driveFileId ? `, availability = 'unknown', drive_name = '', size = NULL` : "")} WHERE id = ${old.id as number}`;
      if (v.kind === "drive" && old.drive_file_id !== v.driveFileId)
        toCheck.push({ id: old.id as number, fileId: v.driveFileId });
    } else {
      const r =
        await db`INSERT INTO software_variants (item_id, label, os, arch, version, kind, drive_file_id, external_url, sort)
VALUES (${itemId}, ${v.label}, ${v.os}, ${v.arch}, ${v.version}, ${v.kind}, ${v.driveFileId}, ${v.externalUrl}, ${sort}) RETURNING id`;
      keepIds.add(r[0].id as number);
      if (v.kind === "drive")
        toCheck.push({ id: r[0].id as number, fileId: v.driveFileId });
    }
  }
  const remove = existing
    .map((e) => e.id as number)
    .filter((x) => !keepIds.has(x));
  if (remove.length)
    await db`DELETE FROM software_variants WHERE id = ANY(${remove})`;
  // Read name, size and date of new Drive files straight away (a few at most; the rest are checked later).
  const notes: string[] = [];
  for (const c of toCheck.slice(0, 6)) {
    const r = await checkVariant(c.id, c.fileId);
    if (r.availability !== "ok") notes.push(r.message);
  }

  await logActivity(
    me,
    mode === "create" ? "Added software" : "Updated software",
    `${f.name} · ${status}`,
  );
  return NextResponse.json({
    ok: true,
    id: itemId,
    slug: f.slug,
    notes: [...new Set(notes)],
  });
}
export const POST = (r: Request) => save(r, "create");
export const PUT = (r: Request) => save(r, "update");

// Removes a listing from the website only. The files in Google Drive are not touched.
export async function DELETE(request: Request) {
  const me = await admin();
  if (!me) return NextResponse.json({ error: "Admins only." }, { status: 403 });
  await ensureSoftwareTables();
  const id = Number(new URL(request.url).searchParams.get("id")) || 0;
  const rows =
    await sql()`DELETE FROM software_items WHERE id = ${id} RETURNING name`;
  if (!rows[0])
    return NextResponse.json(
      { error: "That listing no longer exists." },
      { status: 404 },
    );
  await logActivity(me, "Deleted software listing", String(rows[0].name));
  return NextResponse.json({ ok: true });
}
export const dynamic = "force-dynamic";

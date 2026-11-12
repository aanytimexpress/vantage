import { NextResponse } from "next/server";
import { logActivity } from "@/lib/extras";
import { currentUser, isAdmin } from "@/lib/session";
import {
  getOverrides,
  getTools,
  saveOverrides,
  usageSummary,
} from "@/lib/tool-store";
import { CATEGORIES, STATUSES, TOOLS, type ToolOverride } from "@/lib/tools";

export async function GET() {
  const me = await currentUser();
  if (!me || !isAdmin(me.role))
    return NextResponse.json({ error: "Admins only." }, { status: 403 });
  const [tools, usage] = await Promise.all([
    getTools(),
    usageSummary(30).catch(() => ({})),
  ]);
  return NextResponse.json({ tools, categories: CATEGORIES, usage });
}

// Super admin changes a tool's status, name or description. Only tools in the code registry can be changed.
export async function PUT(request: Request) {
  const me = await currentUser();
  if (me?.role !== "super_admin")
    return NextResponse.json(
      { error: "Only the super admin can change tools." },
      { status: 403 },
    );
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
  } & ToolOverride;
  const tool = TOOLS.find((t) => t.id === body.id);
  if (!tool)
    return NextResponse.json({ error: "Unknown tool." }, { status: 400 });
  if (body.status && !STATUSES.includes(body.status))
    return NextResponse.json({ error: "Unknown status." }, { status: 400 });
  const overrides = await getOverrides();
  const next: ToolOverride = { ...overrides[tool.id] };
  if (body.status) next.status = body.status;
  if (typeof body.name === "string") next.name = body.name.trim().slice(0, 60);
  if (typeof body.description === "string")
    next.description = body.description.trim().slice(0, 200);
  overrides[tool.id] = next;
  await saveOverrides(overrides);
  await logActivity(
    me,
    "Changed a tool",
    `${tool.name}: ${next.status ?? tool.status}`,
  );
  return NextResponse.json({ tools: await getTools() });
}
export const dynamic = "force-dynamic";

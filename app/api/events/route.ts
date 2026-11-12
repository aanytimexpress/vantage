import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { recordEvent } from "@/lib/tool-store";
import { TOOLS } from "@/lib/tools";

// Tools report "open", "complete" and "fail". No file contents are ever sent here.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    tool?: string;
    kind?: string;
    visitorId?: string;
    items?: number;
  };
  if (
    !TOOLS.some((t) => t.id === body.tool) ||
    !["open", "complete", "fail"].includes(body.kind ?? "")
  )
    return NextResponse.json({ ok: false }, { status: 400 });
  const me = await currentUser().catch(() => null);
  const visitorId =
    typeof body.visitorId === "string" &&
    /^[a-z0-9-]{8,64}$/i.test(body.visitorId)
      ? body.visitorId
      : null;
  const items = Number.isInteger(body.items)
    ? Math.min(Math.max(body.items as number, 0), 10000)
    : 0;
  try {
    await recordEvent(
      body.tool!,
      body.kind as "open" | "complete" | "fail",
      me?.id ?? null,
      visitorId,
      items,
    );
  } catch (error) {
    console.error("Recording a usage event failed", error);
  }
  return NextResponse.json({ ok: true });
}
export const dynamic = "force-dynamic";

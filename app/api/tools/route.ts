import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { getTools } from "@/lib/tool-store";
import { CATEGORIES, canSee } from "@/lib/tools";

// Public: the tools this visitor may see, for the menu and the tools page.
export async function GET() {
  const me = await currentUser().catch(() => null);
  const tools = (await getTools()).filter((tool) =>
    canSee(tool, me?.role ?? null),
  );
  return NextResponse.json({
    categories: CATEGORIES,
    tools,
    signedIn: Boolean(me),
    role: me?.role ?? null,
  });
}
export const dynamic = "force-dynamic";

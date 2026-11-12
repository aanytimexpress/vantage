import { NextResponse } from "next/server";
import { isValidChannelId } from "@/lib/discord";
import { logActivity } from "@/lib/extras";
import { currentUser, isAdmin } from "@/lib/session";
import { getChannelId, setChannelId } from "@/lib/settings";

// Only admins can see or change the report channel.
export async function GET() {
  const me = await currentUser();
  if (!me || !isAdmin(me.role))
    return NextResponse.json({ error: "Admins only." }, { status: 403 });
  return NextResponse.json({ channelId: await getChannelId() });
}

export async function PUT(request: Request) {
  const me = await currentUser();
  if (!me || !isAdmin(me.role))
    return NextResponse.json({ error: "Admins only." }, { status: 403 });
  const body = (await request.json().catch(() => ({}))) as {
    channelId?: string;
  };
  const channelId = (body.channelId ?? "").trim();
  if (!isValidChannelId(channelId))
    return NextResponse.json(
      {
        error:
          "That channel ID isn’t valid. Discord channel IDs are 17 to 20 digits.",
      },
      { status: 400 },
    );
  await setChannelId(channelId);
  await logActivity(
    me,
    "Changed the report channel",
    `…${channelId.slice(-4)}`,
  );
  return NextResponse.json({ channelId });
}
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { DiscordError, fetchChannelMessages } from "@/lib/discord";
import { friendlyDiscordError, useBotToken } from "@/lib/discord-config";
import { logActivity } from "@/lib/extras";
import { currentUser, isAdmin } from "@/lib/session";
import { getChannelId } from "@/lib/settings";
import { getRoster } from "@/lib/site";
import {
  getPhotos,
  keyOf,
  learnPhotos,
  pinPhoto,
  resetPhoto,
} from "@/lib/team-photos";

// Team photos for the admin panel: see where each photo came from, refresh from Discord,
// pin a photo by hand or reset it. Only the super admin can change photos.
async function list() {
  const [roster, photos] = await Promise.all([getRoster(), getPhotos()]);
  return roster.map((m) => ({
    name: m.name,
    photo: photos[keyOf(m.name)] ?? null,
  }));
}

export async function GET() {
  const me = await currentUser();
  if (!me || !isAdmin(me.role))
    return NextResponse.json({ error: "Admins only." }, { status: 403 });
  return NextResponse.json({ members: await list() });
}

export async function POST(request: Request) {
  const me = await currentUser();
  if (me?.role !== "super_admin")
    return NextResponse.json(
      { error: "Only the super admin can change team photos." },
      { status: 403 },
    );
  const b = (await request.json().catch(() => ({}))) as {
    action?: string;
    name?: string;
    value?: string;
  };
  try {
    if (b.action === "refresh") {
      await useBotToken();
      const { messages } = await fetchChannelMessages(
        await getChannelId(),
        new Date(Date.now() - 60 * 86400000),
      );
      const changed = await learnPhotos(messages, await getRoster());
      await logActivity(
        me,
        "Refreshed team photos from Discord",
        `${changed} updated`,
      );
      return NextResponse.json({
        members: await list(),
        message: changed
          ? `${changed} photo${changed === 1 ? "" : "s"} updated from Discord.`
          : "All photos are already up to date.",
      });
    }
    const roster = await getRoster();
    const member = roster.find((m) => keyOf(m.name) === keyOf(b.name ?? ""));
    if (!member)
      return NextResponse.json(
        { error: "That person isn’t on the team list." },
        { status: 400 },
      );
    if (b.action === "pin") {
      const photo = await pinPhoto(member.name, b.value ?? "");
      await logActivity(
        me,
        "Set a team photo",
        `${member.name}${photo.discordName ? `→${photo.discordName}` : ""}`,
      );
      return NextResponse.json({
        members: await list(),
        message: `Photo saved for ${member.name}.`,
      });
    }
    if (b.action === "reset") {
      await resetPhoto(member.name);
      await logActivity(me, "Reset a team photo", member.name);
      return NextResponse.json({
        members: await list(),
        message: `${member.name}’s photo will be learned from Discord on the next scan.`,
      });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    const message =
      error instanceof DiscordError
        ? friendlyDiscordError(error.status, error.message)
        : error instanceof Error
          ? error.message
          : "That didn’t work.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
export const dynamic = "force-dynamic";
export const maxDuration = 60;

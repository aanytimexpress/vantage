import { NextResponse } from "next/server";
import { listSavedScans } from "@/lib/admin-store";
import {
  diagnose,
  health,
  recordHealth,
  removeToken,
  saveToken,
  tokenInfo,
} from "@/lib/discord-config";
import { DiscordError, isValidChannelId } from "@/lib/discord";
import { logActivity } from "@/lib/extras";
import { runScan } from "@/lib/scan";
import { currentUser, isAdmin } from "@/lib/session";
import { getChannelId, setChannelId } from "@/lib/settings";

// Discord connection for the admin panel: status, test, token and channel changes, scan now.
// Admins can view, test and scan; only the super admin can change the token.
async function status() {
  const t = await tokenInfo();
  const scans = await listSavedScans().catch(() => []);
  return {
    channelId: await getChannelId(),
    token: {
      source: t.source,
      masked: t.masked,
      savedAt: t.savedAt,
      envAvailable: t.envAvailable,
    },
    health: await health(),
    lastScan: scans[0] ?? null,
    cronSecretSet: Boolean(process.env.CRON_SECRET),
  };
}

export async function GET() {
  const me = await currentUser();
  if (!me || !isAdmin(me.role))
    return NextResponse.json({ error: "Admins only." }, { status: 403 });
  return NextResponse.json(await status());
}

export async function POST(request: Request) {
  const me = await currentUser();
  if (!me || !isAdmin(me.role))
    return NextResponse.json({ error: "Admins only." }, { status: 403 });
  const b = (await request.json().catch(() => ({}))) as {
    action?: string;
    token?: string;
    channelId?: string;
    force?: boolean;
  };

  if (b.action === "test") {
    const result = await diagnose(await getChannelId());
    await recordHealth(
      result.ok,
      "Connection test",
      result.ok
        ? "All checks passed."
        : (result.steps.find((s) => !s.ok)?.detail ?? "A check failed."),
    );
    return NextResponse.json({ test: result, ...(await status()) });
  }

  if (b.action === "save-token" || b.action === "remove-token") {
    if (me.role !== "super_admin")
      return NextResponse.json(
        { error: "Only the super admin can change the bot token." },
        { status: 403 },
      );
    if (b.action === "remove-token") {
      await removeToken();
      await logActivity(
        me,
        "Removed the Discord bot token from the panel",
        "Using the Vercel token if set",
      );
      return NextResponse.json({
        ...(await status()),
        message: "Saved token removed. The Vercel token is used now.",
      });
    }
    const token = (b.token ?? "").trim().replace(/^Bot\s+/i, "");
    if (!/^[A-Za-z0-9._-]{50,100}$/.test(token))
      return NextResponse.json(
        {
          error:
            "That doesn’t look like a Discord bot token. Copy it again from Developer Portal → Bot → Reset Token.",
        },
        { status: 400 },
      );
    // Check the new token works before saving it, so a typo can't break a working connection.
    const check = await diagnose(await getChannelId(), token);
    if (!check.steps[0]?.ok)
      return NextResponse.json(
        {
          error: `Not saved: ${check.steps[0]?.detail ?? "Discord rejected the token."}`,
          test: check,
        },
        { status: 400 },
      );
    await saveToken(token);
    await logActivity(
      me,
      "Changed the Discord bot token",
      check.bot?.name ?? "",
    );
    await recordHealth(
      check.ok,
      "Token changed",
      check.ok
        ? "New token works with the report channel."
        : (check.steps.find((s) => !s.ok)?.detail ?? ""),
    );
    return NextResponse.json({
      test: check,
      ...(await status()),
      message: check.ok
        ? "Token saved and everything works."
        : "Token saved. One check still fails; see below.",
    });
  }

  if (b.action === "save-channel") {
    const channelId = (b.channelId ?? "").trim();
    if (!isValidChannelId(channelId))
      return NextResponse.json(
        {
          error:
            "That channel ID isn’t valid. Discord channel IDs are 17 to 20 digits.",
        },
        { status: 400 },
      );
    const check = await diagnose(channelId);
    if (!check.ok && !b.force)
      return NextResponse.json(
        {
          error:
            "The bot can’t read that channel yet. Fix the step marked below, or save anyway.",
          test: check,
          canForce: true,
        },
        { status: 400 },
      );
    await setChannelId(channelId);
    await logActivity(
      me,
      "Changed the report channel",
      `${check.channel ? `#${check.channel.name}` : ""}…${channelId.slice(-4)}`,
    );
    return NextResponse.json({
      test: check,
      ...(await status()),
      message: "Channel saved.",
    });
  }

  if (b.action === "scan") {
    const now = new Date(Date.now() + 6 * 3600000); // Bangladesh time
    try {
      const r = await runScan(
        now.getUTCMonth(),
        now.getUTCFullYear(),
        `Scan from admin panel (${me.name})`,
      );
      await logActivity(
        me,
        "Scanned Discord from the admin panel",
        `${r.inspected} messages`,
      );
      return NextResponse.json({
        ...(await status()),
        message: `Scanned this month: ${r.inspected} messages read${r.complete ? "" : " (partial)"}.`,
      });
    } catch (error) {
      const message =
        error instanceof DiscordError || error instanceof Error
          ? error.message
          : "The scan failed.";
      return NextResponse.json(
        { error: message, ...(await status()) },
        { status: 502 },
      );
    }
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
export const dynamic = "force-dynamic";
export const maxDuration = 60;

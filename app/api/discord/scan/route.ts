import { NextResponse } from "next/server";
import {
  DiscordError,
  fetchChannelMessages,
  parseReports,
  readBackTo,
} from "@/lib/discord";
import {
  friendlyDiscordError,
  recordHealth,
  useBotToken,
} from "@/lib/discord-config";
import { getChannelId } from "@/lib/settings";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      employee?: string;
      month?: number;
      year?: number;
      channelId?: string;
    };
    const channelId = await getChannelId(); // set by admins only
    await useBotToken();
    const { messages, complete } = await fetchChannelMessages(
      channelId,
      typeof body.month === "number" && typeof body.year === "number"
        ? readBackTo(body.month, body.year)
        : undefined,
    );
    const reports = parseReports(
      messages,
      body.employee ?? "SHAHADAT HOSSAIN BAPPI",
      body.month,
      body.year,
      channelId,
    );
    return NextResponse.json({
      reports,
      inspected: messages.length,
      complete,
      channelId,
    });
  } catch (error) {
    if (error instanceof DiscordError) {
      const message = friendlyDiscordError(error.status, error.message);
      await recordHealth(false, "My hours scan", message);
      return NextResponse.json({ error: message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Could not read Discord messages." },
      { status: 500 },
    );
  }
}
export const dynamic = "force-dynamic";
export const maxDuration = 60;

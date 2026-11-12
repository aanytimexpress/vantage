import { sql } from "./db";
import { seal, unseal } from "./secret-box";

// Discord bot settings that admins can manage from the admin panel, so a broken connection can be fixed without opening Vercel. The bot token saved here (encrypted) wins over the DISCORD_BOT_TOKEN environment variable; removing it falls back to the environment variable.
const API = "https://discord.com/api/v10";
const PURPOSE = "discord-token";
// The Vercel value as it was when the server started (useBotToken below may replace process.env).
const ENV_TOKEN = process.env.DISCORD_BOT_TOKEN ?? "";
// View Channel (1024) + Read Message History (65536): all the bot needs.
export const BOT_PERMISSIONS = 66560;

async function ensure() {
  await sql()`CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`;
}
async function read(key: string) {
  await ensure();
  const rows =
    await sql()`SELECT value, updated_at FROM app_settings WHERE key = ${key}`;
  return rows[0]
    ? {
        value: rows[0].value as string,
        updatedAt: new Date(rows[0].updated_at as string).toISOString(),
      }
    : null;
}
async function write(key: string, value: string) {
  await ensure();
  await sql()`INSERT INTO app_settings (key, value) VALUES (${key}, ${value}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}

export async function tokenInfo() {
  const saved = await read("discord_token").catch(() => null);
  const fromPanel = unseal(saved?.value, PURPOSE);
  const fromEnv = ENV_TOKEN;
  const token = fromPanel || fromEnv;
  return {
    token,
    source: fromPanel
      ? ("panel" as const)
      : fromEnv
        ? ("vercel" as const)
        : ("none" as const),
    masked: token ? `${token.slice(0, 6)}…${token.slice(-4)}` : "",
    savedAt: fromPanel ? (saved?.updatedAt ?? null) : null,
    envAvailable: Boolean(fromEnv),
  };
}
export async function botToken() {
  return (await tokenInfo()).token;
}
// The Discord reader (lib/discord.ts) reads DISCORD_BOT_TOKEN; point it at the token in use before each read.
export async function useBotToken() {
  const t = await botToken();
  if (t) process.env.DISCORD_BOT_TOKEN = t;
  else delete process.env.DISCORD_BOT_TOKEN;
}

// Clearer messages that send people to the admin panel instead of Vercel.
export function friendlyDiscordError(status: number, message: string) {
  if (status === 401)
    return "Discord rejected the bot token. Reset it in the Discord Developer Portal and save the new one in Admin panel → Discord connection.";
  if (status === 403)
    return "Discord denied access to the report channel. Open Admin panel → Discord connection, run the test and follow the fix it shows.";
  if (/not configured/i.test(message))
    return "No Discord bot token is set. Add one in Admin panel → Discord connection.";
  return message;
}
export async function saveToken(token: string) {
  await write("discord_token", seal(token, PURPOSE));
}
export async function removeToken() {
  await ensure();
  await sql()`DELETE FROM app_settings WHERE key = 'discord_token'`;
}

// A short history of Discord reads (manual scans, nightly scans, tests), newest first.
export type HealthEvent = {
  at: string;
  ok: boolean;
  source: string;
  message: string;
};
export async function health(): Promise<HealthEvent[]> {
  try {
    return JSON.parse(
      (await read("discord_health"))?.value ?? "[]",
    ) as HealthEvent[];
  } catch {
    return [];
  }
}
export async function recordHealth(
  ok: boolean,
  source: string,
  message: string,
) {
  try {
    const list = [
      {
        at: new Date().toISOString(),
        ok,
        source,
        message: message.slice(0, 300),
      },
      ...(await health()),
    ].slice(0, 20);
    await write("discord_health", JSON.stringify(list));
  } catch (error) {
    console.error("Could not record Discord health", error);
  }
}

// Checks every link in the chain and says exactly what to fix when one breaks.
export type Step = {
  key: string;
  label: string;
  ok: boolean;
  detail: string;
  fix?: string;
};
export async function diagnose(channelId: string, tokenOverride?: string) {
  const token = tokenOverride ?? (await botToken());
  const steps: Step[] = [];
  let bot: { id: string; name: string } | null = null;
  let channel: { name: string; guildId: string } | null = null;
  const call = (path: string) =>
    fetch(`${API}${path}`, {
      headers: { Authorization: `Bot ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);

  if (!token) {
    steps.push({
      key: "token",
      label: "Bot token",
      ok: false,
      detail: "No bot token is saved here or in Vercel.",
      fix: "Paste the bot token below (Discord Developer Portal → your app → Bot → Reset Token).",
    });
    return { steps, ok: false, bot, channel, inviteUrl: "" };
  }
  const me = await call("/users/@me");
  if (!me)
    steps.push({
      key: "token",
      label: "Bot token",
      ok: false,
      detail: "Discord did not answer.",
      fix: "Discord may be down. Try again in a few minutes.",
    });
  else if (me.status === 401)
    steps.push({
      key: "token",
      label: "Bot token",
      ok: false,
      detail: "Discord rejected the token. It was reset or is wrong.",
      fix: "In the Discord Developer Portal → Bot → Reset Token, copy the new token and save it below.",
    });
  else if (!me.ok)
    steps.push({
      key: "token",
      label: "Bot token",
      ok: false,
      detail: `Discord returned ${me.status}.`,
      fix: "Try again in a minute.",
    });
  else {
    const u = (await me.json()) as {
      id: string;
      username: string;
      global_name?: string;
    };
    bot = { id: u.id, name: u.global_name || u.username };
    steps.push({
      key: "token",
      label: "Bot token",
      ok: true,
      detail: `Signed in as ${bot.name}.`,
    });
  }
  const inviteUrl = bot
    ? `https://discord.com/oauth2/authorize?client_id=${bot.id}&scope=bot&permissions=${BOT_PERMISSIONS}`
    : "";
  if (!bot) return { steps, ok: false, bot, channel, inviteUrl };
  if (!/^\d{17,20}$/.test(channelId)) {
    steps.push({
      key: "channel",
      label: "Report channel",
      ok: false,
      detail: "The channel ID is not valid.",
      fix: "In Discord turn on Developer Mode, right-click the channel → Copy Channel ID, and save it below.",
    });
    return { steps, ok: false, bot, channel, inviteUrl };
  }
  const ch = await call(`/channels/${channelId}`);
  if (!ch || !ch.ok) {
    const status = ch?.status ?? 0;
    steps.push({
      key: "channel",
      label: "Report channel",
      ok: false,
      detail:
        status === 404
          ? "Discord can’t find this channel (deleted, or a wrong ID)."
          : status === 403
            ? "The bot can’t see this channel."
            : `Discord returned ${status || "no answer"}.`,
      fix:
        status === 404
          ? "Copy the channel ID again and save it below."
          : "Add the bot to the server with the invite link below, and give it View Channel in this channel.",
    });
  } else {
    const c = (await ch.json()) as { name?: string; guild_id?: string };
    channel = { name: c.name ?? channelId, guildId: c.guild_id ?? "" };
    steps.push({
      key: "channel",
      label: "Report channel",
      ok: true,
      detail: `#${channel.name}`,
    });
  }
  const msgs = await call(`/channels/${channelId}/messages?limit=1`);
  if (!msgs || !msgs.ok)
    steps.push({
      key: "read",
      label: "Read messages",
      ok: false,
      detail:
        msgs?.status === 403
          ? "The bot can see the channel but can’t read its messages."
          : `Discord returned ${msgs?.status ?? "no answer"}.`,
      fix: "In the channel settings → Permissions, give the bot “Read Message History”. If the server uses the Message Content setting, turn on “Message Content Intent” in the Developer Portal → Bot.",
    });
  else {
    const list = (await msgs.json()) as {
      content?: string;
      timestamp?: string;
    }[];
    const last = list[0];
    const empty = last && !last.content;
    steps.push({
      key: "read",
      label: "Read messages",
      ok: !empty,
      detail: !last
        ? "The channel has no messages yet."
        : empty
          ? "Messages arrive without text."
          : `Latest message: ${new Date(last.timestamp ?? "").toLocaleString("en-GB", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.`,
      fix: empty
        ? "Turn on “Message Content Intent” in the Discord Developer Portal → your app → Bot, then test again."
        : undefined,
    });
  }
  return { steps, ok: steps.every((s) => s.ok), bot, channel, inviteUrl };
}

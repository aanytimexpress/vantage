import {
  friendlyDiscordError,
  recordHealth,
  useBotToken,
} from "./discord-config";
import {
  DiscordError,
  fetchChannelMessages,
  parseReports,
  readBackTo,
  setRoster,
} from "./discord";
import { applyFixes, getFixes } from "./extras";
import { getChannelId } from "./settings";
import { getRoster } from "./site";
import { loadScan, saveScan } from "./store";
import { learnPhotos } from "./team-photos";

// Reads Discord once for a month, saves it, and returns it with admin fixes applied.
export async function runScan(
  month: number,
  year: number,
  source = "Manual scan",
) {
  const channelId = await getChannelId();
  let read: Awaited<ReturnType<typeof fetchChannelMessages>>;
  try {
    await useBotToken();
    read = await fetchChannelMessages(channelId, readBackTo(month, year));
  } catch (error) {
    const wrapped =
      error instanceof DiscordError
        ? new DiscordError(
            error.status,
            friendlyDiscordError(error.status, error.message),
          )
        : error;
    await recordHealth(
      false,
      source,
      wrapped instanceof Error ? wrapped.message : "Discord read failed.",
    );
    throw wrapped;
  }
  const { messages, complete } = read;
  await recordHealth(
    true,
    source,
    `${month + 1}/${year}: ${messages.length} messages read${complete ? "" : " (partial)"}`,
  );
  const roster = await getRoster();
  setRoster(roster);
  const members = roster.map(({ name: employee }) => ({
    employee,
    reports: parseReports(messages, employee, month, year, channelId),
  }));
  // Keep team photos up to date with everyone's current Discord profile picture.
  await learnPhotos(messages, roster).catch((error) =>
    console.error("Learning team photos failed", error),
  );
  let savedAt: string | null = null;
  try {
    savedAt = await saveScan({
      channelId,
      month,
      year,
      inspected: messages.length,
      complete,
      members,
    });
  } catch (error) {
    console.error("Saving the scan failed", error);
  }
  const fixes = await getFixes(channelId, year, month).catch(() => []);
  return {
    members: applyFixes(members, fixes),
    inspected: messages.length,
    complete,
    channelId,
    savedAt,
  };
}

// The saved scan for a month with admin fixes applied, or null.
export async function savedScan(month: number, year: number) {
  const channelId = await getChannelId();
  const saved = await loadScan(channelId, month, year);
  if (!saved) return null;
  const fixes = await getFixes(channelId, year, month).catch(() => []);
  return { ...saved, members: applyFixes(saved.members, fixes) };
}

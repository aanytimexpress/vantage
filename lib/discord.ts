import { EMPLOYEES } from "./employees";

export const DEFAULT_CHANNEL_ID = "1401171063601102850";
const DISCORD_API = "https://discord.com/api/v10";

export type DiscordMessage = {
  id: string;
  content: string;
  timestamp: string;
  author?: { username?: string; global_name?: string; display_name?: string };
};
export type Report = {
  date: string;
  in: string;
  out: string;
  duration: string;
  note: string;
  status: "accepted" | "review";
  sequential: boolean;
  sourceUrl?: string;
  messageId?: string;
};

// Words that are not the name itself. Scan results include a 'Done' label, but the employee name is
// the first word only, so the label is used to find the time and date inside the message text.
const employeeAliases: Record<string, string[]> = {
  "fahim khan": ["fahim"],
  "hasibur rahman": ["hasibur"],
  noman: ["noman"],
  "partho sarkar": ["partho"],
  "rj raju ahmed": ["raju", "raj", "raju ahmed raj", "rj raju"],
  "shahadat hossain bappi": [
    "bappi",
    "shahadat",
    "shahadat hossain",
    "shahadat hossain bappi",
  ],
  "shakibul islam": ["shakibul"],
  "sufiyan rakib": ["sufiyan"],
  "sumon rahman": ["sumon"],
  "toufiq hassan": ["toufiq"],
  "aynal talukder": ["aynal"],
  "emam mehedi": ["emam", "mehedi"],
  "nahid hossain": ["nahid"],
  "rakib talukder": ["rakib"],
  "rezaul karim talukdar": ["rezaul", "rezaul karim"],
  "sakil hossan": ["sakil", "sakil hossan123"],
  "tuhin talukder": ["tuhin"],
  "yunus ali": ["yunus"],
};
// Names are arranged in the Site settings admin panel, so they appear in the same order.
export type RosterEntry = { name: string; aliases?: string[] };
export const DEFAULT_ROSTER: RosterEntry[] = EMPLOYEES.map((name) => ({
  name,
  aliases: employeeAliases[name.toLowerCase()] ?? [],
}));
let activeNames = new Set(EMPLOYEES.map((name) => name.toLowerCase()));
let activeAliases: Record<string, string[]> = employeeAliases;
export function setRoster(roster: RosterEntry[]) {
  activeNames = new Set(roster.map((entry) => entry.name.toLowerCase()));
  activeAliases = Object.fromEntries(
    roster.map((entry) => [
      entry.name.toLowerCase(),
      (entry.aliases ?? []).map((a) => a.toLowerCase()),
    ]),
  );
}

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

// Accepts typos like "Octber" and loose spacing like "28 October2026" or "October 25 ,2026".
const MONTH = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
function parseReportDate(text: string): Date | null {
  const value = text
    .replace(/(\d)st|(\d)nd|(\d)rd|(\d)th/g, "$1$2$3$4")
    .replace(/(\d)(?=\s*\d)/g, "$1 ")
    .trim();
  const match =
    value.match(new RegExp(`^(${MONTH})\\s+(\\d{1,2})\\s*,?\\s*(\\d{2,4})?`)) ??
    value.match(new RegExp(`^(\\d{1,2})\\s+(${MONTH})\\s*,?\\s*(\\d{2,4})?`));
  if (!match) return null;

  const name = match[1].toLowerCase().startsWith("jan")
    ? "jan"
    : match[1].toLowerCase().startsWith("feb")
      ? "feb"
      : match[1].toLowerCase().startsWith("mar")
        ? "mar"
        : match[1].toLowerCase().startsWith("apr")
          ? "apr"
          : match[1].toLowerCase().startsWith("may")
            ? "may"
            : match[1].toLowerCase().startsWith("jun")
              ? "jun"
              : match[1].toLowerCase().startsWith("jul")
                ? "jul"
                : match[1].toLowerCase().startsWith("aug")
                  ? "aug"
                  : match[1].toLowerCase().startsWith("sep")
                    ? "sep"
                    : match[1].toLowerCase().startsWith("oct")
                      ? "oct"
                      : match[1].toLowerCase().startsWith("nov")
                        ? "nov"
                        : "dec";

  const months = [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
  ];
  const month = months.indexOf(name);
  const day = Number(match[2]);
  const year = match[3] ? Number(match[3]) : new Date().getFullYear();
  if (year < 100) year += 2000;

  const parsed = new Date(Date.UTC(year, month, day));
  if (
    parsed.getUTCMonth() !== month ||
    parsed.getUTCDate() !== day ||
    parsed.getUTCFullYear() !== year
  )
    return null;
  return parsed;
}

// Scores a message's author against a team member. Written names don't have to match exactly: "Raju Ahmed" matches "Rj Raju Ahmed", "Sakil Hossan" matches "Sakil Hossan123"; a full-name match wins over a first-name match.
function matchScore(content: string, author: string, employee: string) {
  const full = normalize(employee);
  const aliases = (activeAliases[full] ?? [])
    .map(normalize)
    .filter((alias) => alias && alias !== full);
  const authorText = `${normalize(author)}`;
  const lines = content.split(/\r?\n/).map(normalize).filter(Boolean);
  const has = (text: string, word: string) => text.includes(`${word}`);
  let score = 0;
  if (authorText.trim() === full) score = Math.max(score, 100);
  if (has(authorText, full)) score = Math.max(score, 90);
  if (lines.includes(full)) score = Math.max(score, 85);
  const compactAuthor = authorText.replace(/ /g, "");
  if (compactAuthor.includes(full.replace(/ /g, "")))
    score = Math.max(score, 80); // e.g. "sakilhossan123"
  for (const alias of aliases) {
    const weight = alias.split(" ").length > 1 ? 10 : 0; // two-word aliases are more specific
    if (authorText.trim() === alias) score = Math.max(score, 60 + weight);
    if (lines.includes(alias)) score = Math.max(score, 55 + weight);
    if (has(authorText, alias)) score = Math.max(score, 40 + weight);
    if (compactAuthor.includes(alias.replace(/ /g, "")))
      score = Math.max(score, 30 + weight);
  }
  return score;
}

function duration(start: number, end: number) {
  const minutes = end >= start ? end - start : end + 1440 - start;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

// Every way a written time can be read, in minutes after midnight.
// "06:00" with no AM/PM could be 6:00 AM or 6:00 PM; "18:00" or "6:00 PM" has one reading.
function timeOptions(value: string): number[] | null {
  const match = value.match(/(\d{1,2})\s*(?::|\.)\s*([0-5]\d)\s*(am|pm)?/i);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const meridiem = match[3]?.toLowerCase();
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    return [((hour % 12) + (meridiem === "pm" ? 12 : 0)) * 60 + minute];
  }
  if (hour > 23) return null;
  if (hour === 0 || hour >= 13) return [hour * 60 + minute];
  return [(hour % 12) * 60 + minute, ((hour % 12) + 12) * 60 + minute];
}

function postedMinutes(timestamp: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(timestamp));
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return get("hour") * 60 + get("minute");
}

// Picks the reading with the shortest shift. When AM/PM is missing on both times every
// reading gives the same length, so the post time decides how the times are displayed.
function resolveShift(
  inOptions: number[],
  outOptions: number[],
  posted: number,
) {
  let best: {
    start: number;
    end: number;
    minutes: number;
    gap: number;
  } | null = null;
  for (const start of inOptions)
    for (const end of outOptions) {
      const minutes = end >= start ? end - start : end + 1440 - start;
      const gap = Math.abs(posted - (start + minutes));
      if (
        !best ||
        minutes < best.minutes ||
        (minutes === best.minutes && gap < best.gap)
      )
        best = { start, end, minutes, gap };
    }
  if (!best) return null;
  const overnight = best.end < best.start;
  const inferred =
    (best.end > best.start && best.minutes === 24) ||
    best.minutes === 12 ||
    best.minutes === 18;
  return {
    start: best.start,
    end: best.end,
    minutes: best.minutes,
    overnight,
    inferred,
  };
}
function displayTime(minutes: number | null) {
  if (minutes === null) return "—";
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export function parseReports(
  messages: DiscordMessage[],
  employee: string,
  month?: number,
  year?: number,
  channelId = DEFAULT_CHANNEL_ID,
): Report[] {
  const lower = normalize(employee);
  const full = lower;
  const aliases = (activeAliases[full] ?? []).map(normalize).filter(Boolean);
  const inRe = new RegExp(
    `(${MONTH})\\s+(\\d{1,2})\\s*,?\\s*(\\d{2,4})?\\s*[-–—]?\\s*(\\d{1,2}[.:]\\d{2}\\s*(?:am|pm)?)`,
    "i",
  );
  const outRe = new RegExp(
    `(${MONTH})\\s+(\\d{1,2})\\s*,?\\s*(\\d{2,4})?\\s*[-–—]?\\s*(\\d{1,2}[.:]\\d{2}\\s*(?:am|pm)?)\\s*(?:->|-->|=>|\\u2192|\\u2190)?\\s*(\\d{1,2}[.:]\\d{2}\\s*(?:am|pm)?)`,
    "i",
  );
  const timePattern = "(\\d{1,2}\\s*(?::|\\.)\\s*[0-5]\\d\\s*(?:am|pm)?)";
  const viewed: {
    author: string;
    text: string;
    date: Date | null;
    inOptions: number[] | null;
    outOptions: number[] | null;
    message: DiscordMessage;
  }[] = [];
  const reports: Report[] = [];
  for (const message of messages) {
    const author = (
      message.author?.global_name ||
      message.author?.display_name ||
      message.author?.username ||
      ""
    ).trim();
    const content = message.content;
    const normalized = content.replace(/[–—]/g, "-").replace(/\s+/g, " ");
    if (!content || !author) continue;
    const score = matchScore(content, author, employee as never);
    if (score < 55) continue;
    for (const [date, inStr, outStr, isMonth] of [
      inRe.exec(normalized),
      outRe.exec(normalized),
    ]) {
      const date = parseReportDate(normalized);
      const current = date ? date.toISOString().slice(0, 10) : null;
      const isCurrent =
        current &&
        (month === undefined ||
          (date.getUTCMonth() === month && date.getUTCFullYear() === year));
      if (!date || !isCurrent) continue;
      const inOptions = timeOptions(inStr);
      const outOptions = timeOptions(outStr);
      if (!inOptions || !outOptions) continue;
      const shift = resolveShift(
        inOptions,
        outOptions,
        postedMinutes(message.timestamp),
      );
      if (!shift) continue;
      const display = (value: number | null) =>
        value === null
          ? "—"
          : `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
      const inTime = display(shift.start);
      const outTime = display(shift.end);
      const durationText = duration(shift.start, shift.end);
      const validDuration = shift.minutes >= 30 && shift.minutes <= 18 * 60;
      const reviewReason =
        shift.minutes < 30
          ? "Shift length looks wrong"
          : shift.minutes > 18 * 60
            ? "Shift looks too long"
            : "";
      void normalized;
      const acceptedNote = [
        shift?.inferred ? "AM/PM not written, read as the shortest shift" : "",
        shift?.overnight ? "Overnight shift" : "",
      ]
        .filter(Boolean)
        .join(". ");
      const report: Report = {
        date: current,
        in: inTime,
        out: outTime,
        duration: durationText,
        note: validDuration
          ? acceptedNote ||
            `Parsed from Discord message by ${author || "unknown author"}`
          : reviewReason,
        status: validDuration ? "accepted" : "review",
        sequential: true,
        sourceUrl: `https://discord.com/channels/@me/${channelId}/${message.id}`,
        messageId: message.id,
      };
      reports.push(report);
    }
  }
  const seen = new Set<string>();
  return reports
    .filter((report) => {
      const key =
        report.messageId ?? `${report.date}|${report.in}|${report.out}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

export class DiscordError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const isValidChannelId = (value: string) => /^\d{17,20}$/.test(value);

// Reads newest first until messages are older than 'oldest', up to 10,000 messages.
export async function fetchChannelMessages(
  channelId: string,
  oldest?: Date,
): Promise<{ messages: DiscordMessage[]; complete: boolean }> {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token)
    throw new DiscordError(
      500,
      "The backend Discord bot token is not configured.",
    );
  const messages: DiscordMessage[] = [];
  let before: string | undefined;
  const maxPages = 100;

  for (let page = 0; page < maxPages; page += 1) {
    const params = new URLSearchParams({ limit: "100" });
    if (before) params.set("before", before);
    const response = await fetch(
      `${DISCORD_API}/channels/${channelId}/messages?${params}`,
      {
        headers: { Authorization: `Bot ${token}` },
        cache: "no-store",
      },
    );
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get("retry-after") ?? "1");
      await new Promise((resolve) =>
        setTimeout(resolve, Math.min(Math.max(retryAfter * 1000, 300), 5000)),
      );
      page -= 1;
      continue;
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      const message =
        response.status === 401
          ? "Discord rejected the bot token. Generate a new token in the Discord developer portal and update DISCORD_BOT_TOKEN in Vercel."
          : response.status === 403
            ? "Discord denied access to this channel. Confirm this bot is installed in the server and has View Channel and Read Message History."
            : `Discord returned ${response.status}. ${detail || "Check the channel and bot configuration."}`;
      throw new DiscordError(response.status, message);
    }
    const batch = (await response.json()) as DiscordMessage[];
    messages.push(...batch);
    if (batch.length < 100) return { messages, complete: true };
    const last = batch[batch.length - 1];
    if (oldest && last && new Date(last.timestamp) < oldest)
      return { messages, complete: true };
    before = last?.id;
    if (!before) return { messages, complete: true };
  }
  return { messages, complete: false };
}

// Reports can be posted a few days late, so read a week past the month's start.
export const readBackTo = (month: number, year: number) =>
  new Date(Date.UTC(year, month, 1) - 7 * 86400000);

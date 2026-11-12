import { sql } from "./db";
import { botToken } from "./discord-config";
import type { DiscordMessage, RosterEntry } from "./discord";

// Team member photos, taken from the Discord profile picture of the person who posts each
// member's reports. Learned automatically on every scan; admins can pin a photo by hand
// (a Discord user ID or an image link), and a pinned photo is never replaced automatically.
export type Photo = {
  url: string;
  source: "discord" | "manual";
  discordId?: string;
  discordName?: string;
  updatedAt: string;
};
type Author = {
  id?: string;
  username?: string;
  global_name?: string;
  display_name?: string;
  avatar?: string | null;
};

export const keyOf = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
const avatarUrl = (id: string, hash: string) =>
  `https://cdn.discordapp.com/avatars/${id}/${hash}.${hash.startsWith("a_") ? "gif" : "png"}?size=128`;

async function ensure() {
  await sql()`CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`;
}
export async function getPhotos(): Promise<Record<string, Photo>> {
  try {
    await ensure();
    const rows =
      await sql()`SELECT value FROM app_settings WHERE key = 'team_photos'`;
    return rows[0]
      ? (JSON.parse(rows[0].value as string) as Record<string, Photo>)
      : {};
  } catch {
    return {};
  }
}
async function savePhotos(photos: Record<string, Photo>) {
  await ensure();
  await sql()`INSERT INTO app_settings (key, value) VALUES ('team_photos', ${JSON.stringify(photos)}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}

// How strongly a Discord author name points at a team member (author only, never message text,
// so someone posting about a colleague can't give them their own photo). Full names beat
// short names, so "Sufiyan Rakib" never lands on "Rakib Talukder".
function authorScore(author: string, member: RosterEntry) {
  const full = keyOf(member.name);
  const aliases = member.aliases.map(keyOf).filter((a) => a && a !== full);
  const text = `${keyOf(author)}`,
    compact = text.replace(/ /g, "");
  let score = 0;
  if (text.trim() === full) score = 100;
  else if (text.includes(`${full}`)) score = 90;
  else if (compact.includes(full.replace(/ /g, ""))) score = 80;
  for (const alias of aliases) {
    const bonus = alias.includes(" ") ? 10 : 0;
    if (text.trim() === alias) score = Math.max(score, 60 + bonus);
    else if (text.includes(`${alias}`)) score = Math.max(score, 40 + bonus);
    else if (compact.includes(alias.replace(/ /g, "")))
      score = Math.max(score, 30 + bonus);
  }
  return score;
}

// Picks, for each member, the Discord account that most often posts under their name.
// An account only counts for a member when it matches that member clearly better than anyone else.
export async function learnPhotos(
  messages: DiscordMessage[],
  roster: RosterEntry[],
) {
  const votes = new Map<string, Map<string, { n: number; author: Author }>>();
  for (const message of messages) {
    const author = (message as DiscordMessage & { author?: Author }).author;
    if (!author?.id) continue;
    const names = [
      author.global_name,
      author.display_name,
      author.username,
    ].filter(Boolean) as string[];
    const scored = roster
      .map((m) => ({
        m,
        s: Math.max(0, ...names.map((n) => authorScore(n, m))),
      }))
      .sort((a, b) => b.s - a.s);
    if (!scored[0] || scored[0].s < 30 || scored[0].s === scored[1]?.s)
      continue;
    const key = keyOf(scored[0].m.name);
    const byAuthor = votes.get(key) ?? new Map();
    const entry = byAuthor.get(author.id) ?? { n: 0, author };
    entry.n += 1;
    entry.author = author;
    byAuthor.set(author.id, entry);
    votes.set(key, byAuthor);
  }
  const photos = await getPhotos();
  let changed = 0;
  for (const [key, byAuthor] of votes) {
    if (photos[key]?.source === "manual") continue;
    const best = [...byAuthor.values()].sort((a, b) => b.n - a.n)[0];
    if (!best?.author.avatar || !best.author.id) continue;
    const url = avatarUrl(best.author.id, best.author.avatar);
    if (photos[key]?.url === url) continue;
    photos[key] = {
      url,
      source: "discord",
      discordId: best.author.id,
      discordName: best.author.global_name || best.author.username,
      updatedAt: new Date().toISOString(),
    };
    changed++;
  }
  if (changed) await savePhotos(photos);
  return changed;
}

// Pins a photo for a member: a Discord user ID (or <@mention>) is looked up with the bot; an https image link is used as is.
export async function pinPhoto(member: string, value: string) {
  const key = keyOf(member);
  const photos = await getPhotos();
  const id = value.trim().match(/^<?@?!?(\d{17,20})>?$/)?.[1];
  if (id) {
    const token = await botToken();
    if (!token)
      throw new Error(
        "No Discord bot token is set, so the Discord user can’t be looked up.",
      );
    const res = await fetch(`https://discord.com/api/v10/users/${id}`, {
      headers: { Authorization: `Bot ${token}` },
      cache: "no-store",
    }).catch(() => null);
    if (!res?.ok)
      throw new Error(
        res?.status === 404
          ? "No Discord user has that ID."
          : "Discord could not be reached. Try again.",
      );
    const u = (await res.json()) as Author;
    if (!u.avatar) throw new Error("That Discord user has no profile picture.");
    photos[key] = {
      url: avatarUrl(id, u.avatar),
      source: "manual",
      discordId: id,
      discordName: u.global_name || u.username,
      updatedAt: new Date().toISOString(),
    };
  } else if (/^https:\/\/[^\s"'<>]{8,500}$/.test(value.trim())) {
    photos[key] = {
      url: value.trim(),
      source: "manual",
      updatedAt: new Date().toISOString(),
    };
  } else
    throw new Error(
      "Paste a Discord user ID (right-click the person → Copy User ID) or an https image link.",
    );
  await savePhotos(photos);
  return photos[key];
}
// Removes a member's photo; the next scan learns it from Discord again.
export async function resetPhoto(member: string) {
  const photos = await getPhotos();
  delete photos[keyOf(member)];
  await savePhotos(photos);
}

import { EMPLOYEES } from './employees'

export const DEFAULT_CHANNEL_ID = '1401171063601102850'
const DISCORD_API = 'https://discord.com/api/v10'

export type DiscordMessage = { id: string; content: string; timestamp: string; author?: { username?: string; global_name?: string; display_name?: string } }
export type Report = { date: string; in: string; out: string; duration: string; note: string; status: 'accepted' | 'review'; messageId?: string; sourceUrl?: string }

const employeeAliases: Record<string, string[]> = {
  'fahim khan': ['fahim khan', 'fahim'],
  'hasibur rahman': ['hasibur rahman', 'hasibur', 'hasib'],
  'noman': ['noman'],
  'partho sarkar': ['partho sarkar', 'partho'],
  'rj raju ahmed': ['rj raju ahmed', 'raju ahmed raj', 'raju'],
  'shahadat hossain bappi': ['shahadat hossain bappi', 'shahadat hossain', 'shahadat'],
  'shakibul islam': ['shakibul islam', 'md shakib', 'shakib'],
  'sufiyan rakib': ['sufiyan rakib', 'sufiyan'],
  'sumon rahman': ['sumon rahman', 'sumon'],
  'toufiq hassan': ['toufiq hassan', 'toufiq'],
  'aynal talukder': ['aynal talukder', 'aynal haque', 'aynal'],
  'emam mehedi': ['emam mehedi', 'emam'],
  'nahid hossain': ['nahid hossain', 'nahid'],
  'rakib talukder': ['rakib talukder', 'rakib'],
  'rezaul karim talukdar': ['rezaul karim talukdar', 'rezaul karim', 'rezaul'],
  'sakil hossan': ['sakil hossan', 'sakil'],
  'tuhin talukder': ['tuhin talukder', 'tuhin'],
  'yunus ali': ['yunus ali', 'yunus'],
}

// The roster can be edited by the super admin. Routes call setRoster() before parsing.
export type RosterEntry = { name: string; aliases: string[] }
export const DEFAULT_ROSTER: RosterEntry[] = EMPLOYEES.map(name => ({ name, aliases: employeeAliases[normalize(name)] ?? [] }))
let activeNames: string[] = EMPLOYEES
let activeAliases: Record<string, string[]> = employeeAliases
export function setRoster(roster: RosterEntry[]) {
  activeNames = roster.map(entry => entry.name)
  activeAliases = Object.fromEntries(roster.map(entry => [normalize(entry.name), [normalize(entry.name), ...entry.aliases]]))
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
}

// Accepts typos like "Octber" and loose spacing like "28 October2026" or "October 25 ,2026".
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*'
function parseReportDate(content: string) {
  const value = content.replace(/\s+/g, ' ').trim()
  const match = value.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[-/., ]*${MONTH}[-/., ]*(\\d{4}|\\d{2})\\b`, 'i'))
    ?? value.match(new RegExp(`\\b${MONTH}[-/., ]*(\\d{1,2})(?:st|nd|rd|th)?[ ]*,?[ ]*(\\d{4})\\b`, 'i'))
    ?? value.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/i)
  if (!match) return null
  const monthNames = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec']
  let day: number, month: number, year: number
  if (/^\d{4}$/.test(match[1])) {
    year = Number(match[1]); month = Number(match[2]) - 1; day = Number(match[3])
  } else if (/^\d+$/.test(match[1])) {
    day = Number(match[1]); month = monthNames.findIndex(name => match[2].toLowerCase().startsWith(name)); year = Number(match[3])
  } else {
    month = monthNames.findIndex(name => match[1].toLowerCase().startsWith(name)); day = Number(match[2]); year = Number(match[3])
  }
  if (year < 100) year += 2000
  const parsed = new Date(Date.UTC(year, month, day))
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month && parsed.getUTCDate() === day
    ? `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    : null
}

// How strongly a message points at one team member. 0 means not at all.
// Full names beat short aliases, so "Sufiyan Rakib" never lands on "Rakib Talukder".
function matchScore(content: string, author: string, employee: string) {
  const full = normalize(employee)
  const aliases = (activeAliases[full] ?? []).map(normalize).filter(alias => alias && alias !== full)
  const authorText = ` ${normalize(author)} `
  const lines = content.split(/\r?\n/).map(normalize).filter(Boolean)
  const has = (text: string, word: string) => text.includes(` ${word} `)
  let score = 0
  if (authorText.trim() === full) score = Math.max(score, 100)
  if (has(authorText, full)) score = Math.max(score, 90)
  if (lines.includes(full)) score = Math.max(score, 85)
  const compactAuthor = authorText.replace(/ /g, '')
  if (compactAuthor.includes(full.replace(/ /g, ''))) score = Math.max(score, 80) // e.g. "sakilhossan123"
  for (const alias of aliases) {
    const weight = alias.split(' ').length > 1 ? 10 : 0 // two-word aliases are more specific
    if (authorText.trim() === alias) score = Math.max(score, 60 + weight)
    if (lines.includes(alias)) score = Math.max(score, 55 + weight)
    if (has(authorText, alias)) score = Math.max(score, 40 + weight)
    if (compactAuthor.includes(alias.replace(/ /g, ''))) score = Math.max(score, 30 + weight)
  }
  return score
}

function duration(start: number, end: number) {
  const minutes = end >= start ? end - start : end + 1440 - start
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`
}

// Every way a written time can be read, in minutes after midnight.
// "06:00" with no AM/PM could be 6:00 AM or 6:00 PM; "18:00" or "6:00 PM" has one reading.
function timeOptions(value: string): number[] | null {
  const match = value.match(/(\d{1,2})\s*(?::|\.)\s*([0-5]\d)\s*(am|pm)?/i)
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  const meridiem = match[3]?.toLowerCase()
  if (meridiem) {
    if (hour < 1 || hour > 12) return null
    return [((hour % 12) + (meridiem === 'pm' ? 12 : 0)) * 60 + minute]
  }
  if (hour > 23) return null
  if (hour === 0 || hour >= 13) return [hour * 60 + minute]
  return [(hour % 12) * 60 + minute, ((hour % 12) + 12) * 60 + minute]
}

function postedMinutes(timestamp: string) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(timestamp))
  const get = (type: string) => Number(parts.find(part => part.type === type)?.value ?? 0)
  return get('hour') * 60 + get('minute')
}

// Picks the reading with the shortest shift. When AM/PM is missing on both times every
// reading gives the same length, so the post time decides how the times are displayed.
function resolveShift(inOptions: number[], outOptions: number[], posted: number) {
  let best: { start: number; end: number; minutes: number; gap: number } | null = null
  for (const start of inOptions) for (const end of outOptions) {
    const minutes = (end - start + 1440) % 1440
    if (minutes === 0) continue
    const gap = (posted - end + 1440) % 1440
    if (!best || minutes < best.minutes || (minutes === best.minutes && gap < best.gap)) best = { start, end, minutes, gap }
  }
  if (!best) return null
  return { start: best.start, end: best.end, minutes: best.minutes, overnight: best.end < best.start, inferred: inOptions.length > 1 || outOptions.length > 1 }
}

export function parseReports(messages: DiscordMessage[], employee: string, month?: number, year?: number, channelId = DEFAULT_CHANNEL_ID): Report[] {
  const team = activeNames.some(name => normalize(name) === normalize(employee)) ? activeNames : [...activeNames, employee]
  const reports = messages.flatMap(message => {
    const author = [message.author?.global_name, message.author?.display_name, message.author?.username].filter(Boolean).join(' ')
    const raw = message.content.replace(/\r/g, '').trim()
    const mine = matchScore(raw, author, employee)
    if (!mine) return []
    const best = Math.max(...team.map(name => matchScore(raw, author, name)))
    if (mine < best) return []
    const shared = team.filter(name => normalize(name) !== normalize(employee) && matchScore(raw, author, name) === mine).length > 0

    const normalized = raw.replace(/[–—]/g, '-').replace(/\s+/g, ' ')
    const date = parseReportDate(raw)
    if (!date) return []
    const dateValue = new Date(`${date}T00:00:00Z`)
    if (month !== undefined && year !== undefined && (dateValue.getUTCMonth() !== month || dateValue.getUTCFullYear() !== year)) return []

    const timePattern = '(\\d{1,2}\\s*(?::|\\.)\\s*[0-5]\\d\\s*(?:am|pm)?)'
    const inMatches = [...normalized.matchAll(new RegExp('(?<![a-z])(?:office\\s+(?:in|start)|check\\s*in|start|entry)(?:\\s+time)?\\s*[:=-]*\\s*' + timePattern, 'gi'))]
    const outMatches = [...normalized.matchAll(new RegExp('(?<![a-z])(?:office\\s+(?:out|end)|check\\s*out|end|exit)(?:\\s+time)?\\s*[:=-]*\\s*' + timePattern, 'gi'))]
    const ambiguous = inMatches.length > 1 || outMatches.length > 1
    const inOptions = inMatches.length === 1 ? timeOptions(inMatches[0][1]) : null
    const outOptions = outMatches.length === 1 ? timeOptions(outMatches[0][1]) : null
    const shift = !ambiguous && inOptions && outOptions ? resolveShift(inOptions, outOptions, postedMinutes(message.timestamp)) : null
    const validDuration = !shared && shift !== null && shift.minutes >= 15 && shift.minutes <= 18 * 60
    const display = (value: number | null) => value === null ? '—' : `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`
    const reviewReason = shared ? 'Name matches more than one team member' : ambiguous ? 'Conflicting office time fields' : !inOptions || !outOptions ? 'Office in or out time not found' : 'Shift length looks wrong'
    const acceptedNote = [shift?.inferred ? 'AM/PM not written, read as the shortest shift' : '', shift?.overnight ? 'Overnight shift' : ''].filter(Boolean).join('. ')
    const start = shift?.start ?? (inOptions?.[0] ?? null)
    const end = shift?.end ?? (outOptions?.[0] ?? null)
    return [{
      date,
      in: display(start),
      out: display(end),
      duration: shift ? duration(shift.start, shift.end) : 'Missing',
      note: validDuration ? (acceptedNote || `Parsed from Discord message by ${author || 'unknown author'}`) : reviewReason,
      status: validDuration ? 'accepted' as const : 'review' as const,
      messageId: message.id,
      sourceUrl: `https://discord.com/channels/@me/${channelId}/${message.id}`,
    }]
  })

  const seen = new Set<string>()
  return reports.filter(report => {
    const key = report.messageId ?? `${report.date}|${report.in}|${report.out}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).sort((a, b) => a.date.localeCompare(b.date))
}

export class DiscordError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export const isValidChannelId = (value: string) => /^\d{17,20}$/.test(value)

// Reads newest first until messages are older than `oldest`, up to 10,000 messages.
export async function fetchChannelMessages(channelId: string, oldest?: Date): Promise<{ messages: DiscordMessage[]; complete: boolean }> {
  const token = process.env.DISCORD_BOT_TOKEN
  if (!token) throw new DiscordError(500, 'The backend Discord bot token is not configured.')
  const messages: DiscordMessage[] = []
  let before: string | undefined
  const maxPages = 100

  for (let page = 0; page < maxPages; page += 1) {
    const params = new URLSearchParams({ limit: '100' })
    if (before) params.set('before', before)
    const response = await fetch(`${DISCORD_API}/channels/${channelId}/messages?${params}`, {
      headers: { Authorization: `Bot ${token}` },
      cache: 'no-store',
    })
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get('retry-after') ?? '1')
      await new Promise(resolve => setTimeout(resolve, Math.min(Math.max(retryAfter * 1000, 300), 5000)))
      page -= 1
      continue
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      const message = response.status === 401
        ? 'Discord rejected the bot token. Generate a new token in the Discord developer portal and update DISCORD_BOT_TOKEN in Vercel.'
        : response.status === 403
          ? 'Discord denied access to this channel. Confirm this bot is installed in the server and has View Channel and Read Message History permissions.'
          : `Discord returned ${response.status}. ${detail || 'Check the channel and bot configuration.'}`
      throw new DiscordError(response.status, message)
    }
    const batch = await response.json() as DiscordMessage[]
    messages.push(...batch)
    if (batch.length < 100) return { messages, complete: true }
    const last = batch[batch.length - 1]
    if (oldest && last && new Date(last.timestamp) < oldest) return { messages, complete: true }
    before = last?.id
    if (!before) return { messages, complete: true }
  }
  return { messages, complete: false }
}

// Reports can be posted a few days late, so read a week past the month's start.
export const readBackTo = (month: number, year: number) => new Date(Date.UTC(year, month, 1) - 7 * 86400000)

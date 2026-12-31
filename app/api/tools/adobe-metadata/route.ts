import { NextResponse } from 'next/server'
import { buildPrompt, parseAnswer, SYSTEM, type Mode } from '@/lib/adobe-metadata'
import { designFormat } from '@/lib/design-format'
import { AiError, askVision, ensureAiTables, getAiSettings, PROVIDERS, targets } from '@/lib/ai'
import { sql } from '@/lib/db'
import { currentUser, isAdmin } from '@/lib/session'
import { getTools } from '@/lib/tool-store'

const TOOL = 'adobe-stock-metadata-generator'
const MIMES = ['image/jpeg', 'image/png', 'image/webp']

// Tool settings the page needs (never the API key).
export async function GET() {
  const me = await currentUser()
  if (!me) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const s = await getAiSettings()
  // AI calls made today (Bangladesh time): everyone's for an admin, your own otherwise.
  let usedToday = 0
  try {
    await ensureAiTables()
    const admin = isAdmin(me.role)
    const rows = await sql()`SELECT count(*)::int AS n FROM metadata_generations WHERE status IN ('done', 'failed', 'busy') AND provider IS NOT NULL
      AND (created_at AT TIME ZONE 'Asia/Dhaka')::date = (now() AT TIME ZONE 'Asia/Dhaka')::date AND (${admin} OR user_id = ${me.id})`
    usedToday = (rows[0]?.n as number) ?? 0
  } catch { /* the count is only informational */ }
  return NextResponse.json({ configured: targets(s).length > 0, maxUploadMb: s.maxUploadMb, maxBatch: s.maxBatch, concurrency: s.concurrency, isAdmin: isAdmin(me.role), usedToday })
}

// Generates (or regenerates part of) the metadata for one image. The image is not stored.
const DAILY_LIMIT = Number(process.env.METADATA_DAILY_LIMIT || 2000)

export async function POST(request: Request) {
  const me = await currentUser()
  if (!me) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const tool = (await getTools()).find(t => t.id === TOOL)
  if (tool && tool.status !== 'active') return NextResponse.json({ error: 'This tool is turned off right now.' }, { status: 403 })
  const body = await request.json().catch(() => ({})) as { filename?: string; image?: string; mime?: string; mode?: Mode; hint?: string; aiMade?: boolean; aiLast?: boolean; avoid?: string[]; imageHash?: string; reuse?: boolean; currentTitle?: string; currentKeywords?: string[]; size?: string; folder?: string; file?: string }
  const filename = String(body.filename ?? 'image').slice(0, 200)
  const mode: Mode = body.mode === 'title' || body.mode === 'keywords' ? body.mode : 'all'
  const mime = MIMES.includes(body.mime ?? '') ? body.mime! : ''
  if (!mime || typeof body.image !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(body.image.slice(0, 200))) return NextResponse.json({ error: 'Send a JPG, PNG or WebP image.' }, { status: 400 })
  if (body.image.length > 6_000_000) return NextResponse.json({ error: 'The image is too large. Try a smaller preview.' }, { status: 413 })

  const aiMade = Boolean(body.aiMade), aiLast = Boolean(body.aiLast)
  const imageHash = typeof body.imageHash === 'string' && /^[a-f0-9]{64}$/.test(body.imageHash) ? body.imageHash : null
  await ensureAiTables()
  // Every request is a fresh AI generation: an earlier result for the same design is never handed back,
  // so uploading the same template or folder again always gives new tags.

  const s = await getAiSettings()
  const order = targets(s)
  if (!order.length) return NextResponse.json({ error: 'The AI provider is not set up yet. An admin needs to add an API key.', code: 'not_configured' }, { status: 503 })
  const recent = await sql()`SELECT count(*)::int AS n FROM metadata_generations WHERE user_id = ${me.id} AND provider IS NOT NULL AND created_at > now() - interval '1 minute'`
  if ((recent[0]?.n as number) >= s.perMinute) return NextResponse.json({ error: 'Too many requests in a minute. Wait a moment and it will continue.', code: 'rate_limited' }, { status: 429 })
  // A daily ceiling per account (admins have none), so nobody can spend the AI allowance with a pile of new accounts.
  if (!isAdmin(me.role)) {
    const day = await sql()`SELECT count(*)::int AS n FROM metadata_generations WHERE user_id = ${me.id} AND provider IS NOT NULL AND created_at > now() - interval '1 day'`
    if ((day[0]?.n as number) >= DAILY_LIMIT) return NextResponse.json({ error: `You have reached today’s limit of ${DAILY_LIMIT} generations. It resets within 24 hours.`, code: 'daily_limit' }, { status: 429 })
  }

  const avoid = Array.isArray(body.avoid) ? body.avoid.map(String).map(w => w.trim().toLowerCase()).filter(Boolean).slice(0, 60) : []
  const text = (v: unknown) => typeof v === 'string' ? v.slice(0, 300) : ''
  const format = designFormat({ size: text(body.size), folder: text(body.folder), file: text(body.file) })
  const prompt = buildPrompt(mode, { format, name: [text(body.folder), text(body.file), text(body.filename)].filter(Boolean).join(' '), hint: body.hint, aiMade, avoid, currentTitle: body.currentTitle, currentKeywords: Array.isArray(body.currentKeywords) ? body.currentKeywords.slice(0, 49).map(String) : [] })
  // Try the main provider, then the backup. Without a real backup, a busy Gemini model is retried once
  // with a sister model (same key): "high demand" is usually limited to one model at a time.
  // Everything stays inside the 60 second function limit.
  // With a backup from another company, that sister model is tried in between, so the backup's small free
  // allowance is only used when Gemini can't answer at all.
  const sister = order[0].provider === 'gemini' && order[1]?.provider !== 'gemini' ? PROVIDERS.gemini.models.find(m => m !== order[0].model) : undefined
  const plan = order.length > 1 ? (sister ? [order[0], { provider: order[0].provider, model: sister }, order[1]] : order) : [order[0], sister ? { provider: order[0].provider, model: sister } : order[0]]
  const busy: AiError[] = []
  const errors: string[] = []
  const started = Date.now()
  let last = plan[0]
  for (let i = 0; i < plan.length; i++) {
    const target = plan[i]
    const left = 55_000 - (Date.now() - started)
    if (left < 10_000) break
    // Two tries fit in the 60 second limit: the first may use about half, so a slow or overloaded model
    // never uses up the time the second try (backup provider or sister model) needs.
    const budget = i === plan.length - 1 ? Math.min(40_000, left) : Math.min(plan.length > 2 ? (i ? 14_000 : 20_000) : 27_000, left - 12_000)
    last = target
    try {
      const answer = await askVision(s, target, SYSTEM, prompt, body.image, mime, budget)
      const meta = parseAnswer(answer.text, aiMade, aiLast, format)
      if (meta.keywords && avoid.length) meta.keywords = meta.keywords.filter(k => !avoid.includes(k))
      if ((mode !== 'keywords' && !meta.title) || (mode !== 'title' && !meta.keywords?.length)) throw new Error('The AI answer was incomplete.')
      const rows = await sql()`INSERT INTO metadata_generations (user_id, filename, title, keywords, template_type, status, provider, model, mode, input_tokens, output_tokens, image_hash, category)
        VALUES (${me.id}, ${filename}, ${meta.title ?? body.currentTitle ?? null}, ${JSON.stringify(meta.keywords ?? body.currentKeywords ?? [])}, ${meta.templateType ?? null}, 'done', ${target.provider}, ${target.model}, ${mode}, ${answer.inputTokens}, ${answer.outputTokens}, ${imageHash}, ${meta.category ?? null}) RETURNING id`
      return NextResponse.json({ id: rows[0].id, ...meta, provider: PROVIDERS[target.provider].label })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The AI request failed.'
      errors.push(`${PROVIDERS[target.provider].label}: ${message}`)
      // Busy, over the per-minute limit, too slow, unreachable, or an answer that wasn't usable: all of these
      // pass by themselves, so the page waits and tries again instead of marking the template as failed.
      if (!(error instanceof AiError) || [429, 500, 502, 503, 504].includes(error.status)) busy.push(error instanceof AiError ? error : new AiError(502, message))
      // A wrong key or model can't be fixed by trying again; a backup is still tried.
      if (order.length === 1 && error instanceof AiError && [400, 401, 403, 404, 413].includes(error.status)) break
      // A used-up quota is shared by every model on the same key, so the sister model can't help.
      if (order.length === 1 && error instanceof AiError && error.status === 429) break
    }
  }
  const lastError = errors.join(' · ') || 'The AI request failed.'
  // Every attempt failed because the provider was busy or over its limit: tell the page to wait and try
  // again, instead of marking the image as failed. A used-up daily quota can't be waited out in minutes.
  if (busy.length && busy.length === errors.length) {
    const text = busy.map(e => e.message).join(' ')
    const daily = /per ?day|PerDay|daily/i.test(text)
    const wait = Math.min(60, Math.max(8, Math.ceil(Number(text.match(/retry in ([\d.]+)\s*s/i)?.[1] ?? text.match(/"?retryDelay"?:?\s*"?([\d.]+)s/i)?.[1] ?? 15))))
    await sql()`INSERT INTO metadata_generations (user_id, filename, status, error, provider, model, mode) VALUES (${me.id}, ${filename}, 'busy', ${lastError.slice(0, 300)}, ${last.provider}, ${last.model}, ${mode})`
    return NextResponse.json(daily
      ? { error: 'Today’s AI limit is used up. An admin can add a backup AI provider in AI settings, or try again tomorrow.', code: 'daily_quota' }
      : { error: 'The AI is busy right now. Trying again shortly…', code: 'busy', retryAfter: wait }, { status: daily ? 429 : 503, headers: daily ? {} : { 'Retry-After': String(wait) } })
  }
  await sql()`INSERT INTO metadata_generations (user_id, filename, status, error, provider, model, mode) VALUES (${me.id}, ${filename}, 'failed', ${lastError.slice(0, 300)}, ${last.provider}, ${last.model}, ${mode})`
  return NextResponse.json({ error: lastError }, { status: 502 })
}
export const dynamic = 'force-dynamic'
export const maxDuration = 60

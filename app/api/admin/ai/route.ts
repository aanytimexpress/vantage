import { NextResponse } from 'next/server'
import { DEFAULT_AI, encryptKey, ensureAiTables, getAiSettings, hasKey, isProvider, maskedKeys, PROVIDERS, saveAiSettings, targets, testProvider, type AiSettings, type Provider } from '@/lib/ai'
import { sql } from '@/lib/db'
import { logActivity } from '@/lib/extras'
import { currentUser } from '@/lib/session'

const clamp = (v: unknown, min: number, max: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d }
const cleanModel = (v: unknown, p: Provider) => typeof v === 'string' && /^[a-zA-Z0-9@/._:-]{2,100}$/.test(v.trim()) ? v.trim() : PROVIDERS[p].defaultModel

// Public view of the settings: never the keys themselves, only whether each is saved (masked).
function view(s: Awaited<ReturnType<typeof getAiSettings>>) {
  const masked = maskedKeys(s)
  return {
    provider: s.provider, model: s.model, backupProvider: s.backupProvider, backupModel: s.backupModel, cfAccountId: s.cfAccountId,
    maxUploadMb: s.maxUploadMb, maxBatch: s.maxBatch, concurrency: s.concurrency, perMinute: s.perMinute,
    keys: Object.fromEntries((Object.keys(PROVIDERS) as Provider[]).map(p => [p, { saved: Boolean(masked[p]), masked: masked[p], ready: hasKey(s, p) }])),
    ready: targets(s).length > 0,
  }
}

// AI settings and usage. Super admin only. Keys are only ever written, never read back.
export async function GET() {
  const me = await currentUser()
  if (me?.role !== 'super_admin') return NextResponse.json({ error: 'Only the super admin can see AI settings.' }, { status: 403 })
  const s = await getAiSettings()
  await ensureAiTables()
  const [totals, daily, failures, byProvider] = await Promise.all([
    sql()`SELECT count(*) FILTER (WHERE status = 'done')::int AS done, count(*) FILTER (WHERE status = 'failed')::int AS failed,
      coalesce(sum(input_tokens), 0)::bigint AS input, coalesce(sum(output_tokens), 0)::bigint AS output, count(DISTINCT user_id)::int AS users
      FROM metadata_generations WHERE created_at > now() - interval '30 days'`,
    sql()`SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'Asia/Dhaka'), 'YYYY-MM-DD') AS day, count(*) FILTER (WHERE status = 'done')::int AS done, count(*) FILTER (WHERE status = 'failed')::int AS failed
      FROM metadata_generations WHERE created_at > now() - interval '14 days' GROUP BY 1 ORDER BY 1`,
    sql()`SELECT filename, error, created_at FROM metadata_generations WHERE status = 'failed' ORDER BY created_at DESC LIMIT 10`,
    sql()`SELECT provider, count(*)::int AS n FROM metadata_generations WHERE status = 'done' AND created_at > now() - interval '1 day' GROUP BY 1`,
  ])
  const t = totals[0] ?? {}
  return NextResponse.json({
    settings: view(s),
    providers: PROVIDERS,
    usage: {
      done: t.done ?? 0, failed: t.failed ?? 0, inputTokens: Number(t.input ?? 0), outputTokens: Number(t.output ?? 0), users: t.users ?? 0, daily,
      today: Object.fromEntries(byProvider.map(r => [r.provider as string, r.n as number])),
      failures: failures.map(f => ({ filename: f.filename, error: f.error, at: new Date(f.created_at as string).toISOString() })),
    },
  })
}

export async function PUT(request: Request) {
  const me = await currentUser()
  if (me?.role !== 'super_admin') return NextResponse.json({ error: 'Only the super admin can change AI settings.' }, { status: 403 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const current = await getAiSettings()
  const provider = isProvider(body.provider) ? body.provider : current.provider
  const backupProvider: Provider | '' = isProvider(body.backupProvider) ? body.backupProvider : ''
  const keys = { ...current.keys }
  const changed: string[] = []
  const incoming = (body.apiKeys ?? {}) as Record<string, unknown>
  for (const p of Object.keys(PROVIDERS) as Provider[]) {
    const k = typeof incoming[p] === 'string' ? (incoming[p] as string).trim() : ''
    if (k) { keys[p] = encryptKey(k.slice(0, 300)); changed.push(`new ${PROVIDERS[p].label} key`) }
  }
  for (const p of Array.isArray(body.removeKeys) ? body.removeKeys : []) if (isProvider(p) && keys[p]) { delete keys[p]; changed.push(`${PROVIDERS[p].label} key removed`) }
  const cfAccountId = typeof body.cfAccountId === 'string' && /^[a-f0-9]{0,64}$/i.test(body.cfAccountId.trim()) ? body.cfAccountId.trim() : current.cfAccountId
  const next: AiSettings = {
    ...current, provider, model: cleanModel(body.model, provider),
    backupProvider, backupModel: backupProvider ? cleanModel(body.backupModel, backupProvider) : '',
    keys, cfAccountId,
    maxUploadMb: clamp(body.maxUploadMb, 1, 50, DEFAULT_AI.maxUploadMb),
    maxBatch: clamp(body.maxBatch, 1, 500, DEFAULT_AI.maxBatch),
    concurrency: clamp(body.concurrency, 1, 6, DEFAULT_AI.concurrency),
    perMinute: clamp(body.perMinute, 5, 200, DEFAULT_AI.perMinute),
  }
  await saveAiSettings(next)
  await logActivity(me, 'Changed AI settings', [`${PROVIDERS[provider].label} · ${next.model}`, backupProvider ? `backup ${PROVIDERS[backupProvider].label} · ${next.backupModel}` : 'no backup', ...changed].join(' · '))
  return NextResponse.json({ ok: true, settings: view(next) })
}
// Tries one provider with its saved key and says whether it answered and could read a picture.
export async function POST(request: Request) {
  const me = await currentUser()
  if (me?.role !== 'super_admin') return NextResponse.json({ error: 'Only the super admin can test AI providers.' }, { status: 403 })
  const body = await request.json().catch(() => ({})) as { provider?: unknown; model?: unknown }
  if (!isProvider(body.provider)) return NextResponse.json({ error: 'Choose a provider.' }, { status: 400 })
  try {
    const model = cleanModel(body.model, body.provider)
    return NextResponse.json({ ok: true, model, ...await testProvider(await getAiSettings(), body.provider, model) })
  } catch (error) { return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : 'The test failed.' }) }
}
export const maxDuration = 60
export const dynamic = 'force-dynamic'

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { sql } from './db'

// AI provider settings for vision tools. API keys are stored encrypted in the database
// (AES-256-GCM, key derived from AUTH_SECRET) and never sent to the browser.
// A main provider is used first; an optional backup provider takes over when the main one fails
// (timeout, daily limit reached, server error).
export type Provider = 'gemini' | 'groq' | 'mistral' | 'cerebras' | 'cloudflare' | 'anthropic' | 'openai'
type ProviderInfo = { label: string; defaultModel: string; models: string[]; free: boolean; keyHint: string; needsAccountId?: boolean }
export const PROVIDERS: Record<Provider, ProviderInfo> = {
  gemini: { label: 'Google Gemini', free: true, defaultModel: 'gemini-3.5-flash-lite', models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash'], keyHint: 'aistudio.google.com → Get API key' },
  // Free plan (Dec 2026): about 100 pictures a day and 8K tokens a minute, so a backup and not a main provider.
  groq: { label: 'Groq', free: true, defaultModel: 'qwen/qwen3.8-27b', models: ['qwen/qwen3.8-27b'], keyHint: 'console.groq.com → API Keys' },
  // Mistral's free plan stopped including the API in Nov 2026 (402 "You need a subscription"): it needs prepaid credit.
  mistral: { label: 'Mistral', free: false, defaultModel: 'mistral-small-latest', models: ['mistral-small-latest', 'mistral-large-latest', 'ministral-14b-latest'], keyHint: 'console.mistral.ai → API keys' },
  // Cerebras has no lasting free plan any more, only a short trial credit.
  cerebras: { label: 'Cerebras', free: false, defaultModel: 'gemma-4-31b', models: ['gemma-4-31b'], keyHint: 'cloud.cerebras.ai → API Keys' },
  cloudflare: { label: 'Cloudflare Workers AI', free: true, needsAccountId: true, defaultModel: '@cf/meta/llama-4-scout-17b-16e-instruct', models: ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/qwen/qwen3.8-27b', '@cf/meta/llama-3.2-11b-vision-instruct'], keyHint: 'dash.cloudflare.com → AI → Workers AI → Use REST API (token with Workers AI permission)' },
  anthropic: { label: 'Anthropic Claude', free: false, defaultModel: 'claude-sonnet-5-5', models: ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'], keyHint: 'console.anthropic.com → API Keys' },
  openai: { label: 'OpenAI', free: false, defaultModel: 'gpt-4.1-mini', models: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o'], keyHint: 'platform.openai.com → API keys' },
}
export const isProvider = (v: unknown): v is Provider => typeof v === 'string' && v in PROVIDERS

export type AiSettings = {
  provider: Provider; model: string
  backupProvider: Provider | ''; backupModel: string
  keys: Partial<Record<Provider, string>>; cfAccountId: string
  keyEnc?: string // legacy single key, migrated into keys on read
  maxUploadMb: number; maxBatch: number; concurrency: number; perMinute: number
}
export const DEFAULT_AI: AiSettings = { provider: 'gemini', model: PROVIDERS.gemini.defaultModel, backupProvider: '', backupModel: '', keys: {}, cfAccountId: '', maxUploadMb: 20, maxBatch: 200, concurrency: 3, perMinute: 30 }

const secretKey = () => createHash('sha256').update(`${process.env.AUTH_SECRET ?? ''}:ai-key`).digest()
export function encryptKey(plain: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', secretKey(), iv)
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), data].map(b => b.toString('base64url')).join('.')
}
function decryptKey(value: string | undefined) {
  if (!value) return ''
  try {
    const [iv, tag, data] = value.split('.').map(p => Buffer.from(p, 'base64url'))
    const decipher = createDecipheriv('aes-256-gcm', secretKey(), iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
  } catch { return '' }
}

let ready: Promise<unknown> | null = null
export async function ensureAiTables() {
  ready ??= (async () => {
    await sql()`CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`
    await sql()`CREATE TABLE IF NOT EXISTS metadata_generations (
      id bigserial PRIMARY KEY, user_id int NOT NULL, filename text NOT NULL, title text, keywords text, template_type text,
      status text NOT NULL, error text, provider text, model text, mode text, input_tokens int, output_tokens int,
      created_at timestamptz NOT NULL DEFAULT now())`
    await sql()`CREATE INDEX IF NOT EXISTS metadata_generations_user ON metadata_generations (user_id, created_at DESC)`
    // Added Nov 2026: a fingerprint of the image (to reuse an earlier result for the same design) and the
    // Adobe Stock category number.
    await sql()`ALTER TABLE metadata_generations ADD COLUMN IF NOT EXISTS image_hash text`
    await sql()`ALTER TABLE metadata_generations ADD COLUMN IF NOT EXISTS category int`
    await sql()`CREATE INDEX IF NOT EXISTS metadata_generations_hash ON metadata_generations (user_id, image_hash)`
  })().catch(error => { ready = null; throw error })
  await ready
}
export async function getAiSettings(): Promise<AiSettings> {
  try {
    await ensureAiTables()
    const rows = await sql()`SELECT value FROM app_settings WHERE key = 'ai'`
    if (!rows[0]) return DEFAULT_AI
    const saved = JSON.parse(rows[0].value as string) as Partial<AiSettings>
    const s: AiSettings = { ...DEFAULT_AI, ...saved, keys: { ...(saved.keys ?? {}) } }
    if (!isProvider(s.provider)) s.provider = DEFAULT_AI.provider
    if (s.backupProvider && !isProvider(s.backupProvider)) s.backupProvider = ''
    // Older settings kept one key for the chosen provider: move it into the per-provider list.
    if (saved.keyEnc && !s.keys[s.provider]) s.keys[s.provider] = saved.keyEnc
    delete s.keyEnc
    // Old Gemini models (1.x / 2.x) are retired for new API keys: use the current default instead.
    if (s.provider === 'gemini' && /^gemini-(1|2)\./.test(s.model)) s.model = PROVIDERS.gemini.defaultModel
    if (s.backupProvider === 'gemini' && /^gemini-(1|2)\./.test(s.backupModel)) s.backupModel = PROVIDERS.gemini.defaultModel
    return s
  } catch { return DEFAULT_AI }
}
export async function saveAiSettings(settings: AiSettings) {
  await ensureAiTables()
  const { keyEnc: _legacy, ...clean } = settings
  await sql()`INSERT INTO app_settings (key, value) VALUES ('ai', ${JSON.stringify(clean)}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`
}
// Whether a provider can be called: it has a key (and Cloudflare also needs its account ID).
export const hasKey = (s: AiSettings, p: Provider = s.provider) => Boolean(decryptKey(s.keys[p])) && (!PROVIDERS[p].needsAccountId || Boolean(s.cfAccountId))
export const maskedKeys = (s: AiSettings) => Object.fromEntries((Object.keys(PROVIDERS) as Provider[]).map(p => {
  const k = decryptKey(s.keys[p]); return [p, k ? `${k.slice(0, 6)}…${k.slice(-4)}` : '']
})) as Record<Provider, string>
// The providers to try, in order: the main one, then the backup if it is set up.
export function targets(s: AiSettings) {
  const list: { provider: Provider; model: string }[] = []
  if (hasKey(s, s.provider)) list.push({ provider: s.provider, model: s.model || PROVIDERS[s.provider].defaultModel })
  if (s.backupProvider && hasKey(s, s.backupProvider) && !(s.backupProvider === s.provider && (s.backupModel || PROVIDERS[s.backupProvider].defaultModel) === s.model))
    list.push({ provider: s.backupProvider, model: s.backupModel || PROVIDERS[s.backupProvider].defaultModel })
  return list
}

export class AiError extends Error { constructor(public status: number, message: string) { super(message) } }

// fetch with a hard time limit, so a slow provider can never hold the request until Vercel kills it (60s).
async function timedFetch(url: string, init: RequestInit, timeoutMs: number, label: string) {
  try { return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) }) }
  catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) throw new AiError(504, `${label} took longer than ${Math.round(timeoutMs / 1000)} seconds to answer.`)
    throw new AiError(502, `Could not reach ${label}: ${error instanceof Error ? error.message : 'network error'}`)
  }
}
// Mistral may put an object or a list in message or detail, so anything that isn't text is written out as JSON.
type ErrorBody = { error?: { message?: string } | string; errors?: { message?: string }[]; message?: unknown; detail?: unknown }
const errorText = (b: ErrorBody) => {
  const other = b.message ?? b.detail
  return (typeof b.error === 'string' ? b.error : b.error?.message) ?? b.errors?.[0]?.message ?? (other === undefined || other === null ? undefined : typeof other === 'string' ? other : JSON.stringify(other).slice(0, 300))
}

// Sends one image and one instruction to a vision model and returns the text answer.
export async function askVision(s: AiSettings, target: { provider: Provider; model: string }, system: string, prompt: string, imageBase64: string, mime: string, timeoutMs = 40_000) {
  const { provider, model } = target
  const label = PROVIDERS[provider].label
  const key = decryptKey(s.keys[provider])
  if (!key) throw new AiError(503, `${label} is not set up yet.`)
  let res: Response, text = '', inputTokens = 0, outputTokens = 0

  if (provider === 'anthropic') {
    res = await timedFetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 4000, system, messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: mime, data: imageBase64 } }, { type: 'text', text: prompt }] }] }),
    }, timeoutMs, label)
    const body = await res.json().catch(() => ({})) as ErrorBody & { content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number } }
    if (!res.ok) throw new AiError(res.status, errorText(body) ?? `${label} returned ${res.status}`)
    text = (body.content ?? []).filter(c => c.type === 'text').map(c => c.text).join('')
    inputTokens = body.usage?.input_tokens ?? 0; outputTokens = body.usage?.output_tokens ?? 0
  } else if (provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
    const send = (thinking: boolean) => timedFetch(url, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 8192, ...(thinking ? { thinkingConfig: { thinkingLevel: 'low' } } : {}) }, contents: [{ role: 'user', parts: [{ inlineData: { mimeType: mime, data: imageBase64 } }, { text: prompt }] }] }),
    }, timeoutMs, label)
    // Low "thinking" keeps answers fast. If the model rejects that setting, send the plain request instead.
    res = await send(true)
    if (res.status === 400) {
      const peek = await res.clone().json().catch(() => ({})) as ErrorBody
      if (/think/i.test(errorText(peek) ?? '')) res = await send(false)
    }
    const body = await res.json().catch(() => ({})) as ErrorBody & { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number } }
    if (!res.ok) throw new AiError(res.status, errorText(body) ?? `${label} returned ${res.status}`)
    text = (body.candidates?.[0]?.content?.parts ?? []).filter(p => !p.thought).map(p => p.text ?? '').join('')
    inputTokens = body.usageMetadata?.promptTokenCount ?? 0; outputTokens = body.usageMetadata?.candidatesTokenCount ?? 0
  } else {
    // OpenAI, Groq, Mistral, Cerebras and Cloudflare Workers AI all speak the OpenAI chat-completions format.
    const url = provider === 'openai' ? 'https://api.openai.com/v1/chat/completions'
      : provider === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions'
      : provider === 'mistral' ? 'https://api.mistral.ai/v1/chat/completions'
      : provider === 'cerebras' ? 'https://api.cerebras.ai/v1/chat/completions'
      : `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(s.cfAccountId)}/ai/v1/chat/completions`
    const payload: Record<string, unknown> = {
      model,
      messages: [{ role: 'system', content: system }, { role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:${mime};base64,${imageBase64}` } }] }],
    }
    if (provider === 'openai') { payload.max_completion_tokens = 4000; payload.response_format = { type: 'json_object' } }
    else payload.max_tokens = 3000
    if (provider === 'mistral' || provider === 'groq') payload.response_format = { type: 'json_object' }
    if (provider === 'groq') {
      payload.max_tokens = 1500 // the whole allowance counts towards Groq's per-minute token limit
      if (/qwen/i.test(model)) payload.reasoning_effort = 'none' // straight to the answer, without a long thinking part
    }
    res = await timedFetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify(payload) }, timeoutMs, label)
    const body = await res.json().catch(() => ({})) as ErrorBody & { choices?: { message?: { content?: string | { type?: string; text?: string }[] } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } }
    if (!res.ok) throw new AiError(res.status, errorText(body) ?? `${label} returned ${res.status}`)
    const content = body.choices?.[0]?.message?.content
    text = typeof content === 'string' ? content : Array.isArray(content) ? content.map(c => c.text ?? '').join('') : ''
    inputTokens = body.usage?.prompt_tokens ?? 0; outputTokens = body.usage?.completion_tokens ?? 0
  }
  return { text, inputTokens, outputTokens }
}

// A small picture (a yellow square on blue) for the Test button in AI settings.
const TEST_IMAGE = '/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYwLjMxLjEwMgD/2wBDAAgQEBMQExYWFhYWFhoYGhsbGxoaGhobGxsdHR0iIiIdHR0bGx0dICAiIiUmJSMjIiMmJigoKDAwLi44ODpFRVP/xAB2AAEBAQEAAAAAAAAAAAAAAAAABQcGAQEBAQEBAAAAAAAAAAAAAAAABwQGBRABAAADCAMBAQAAAAAAAAAAAAIDATRTgrIV0gQFEhGiMUERAAICAQIBDQEAAAAAAAAAAAABAgMEUyHRE5Jzk7FyFDRRMxGyQnH/wAARCACAAIADASIAAhEAAxEA/9oADAMBAAIRAxEAPwCQAoRywAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHdcPhyJsiCOOD3FXy918oqfkVafyqnp/Fu/qPcdfZZeLPVaRTKy8iORcldakrZpJWSSSUnstzuaqq3XBuEH8xj+V6fwi6fxbv6j3Gn8W7+o9y0MHjMrXu6yfE0cjVpw5q4EXT+Ld/Ue40/i3f1HuWg8Zla93WT4jkatOHNXAi6fxbv6j3JnM4ciVIjjgg9RU8fVfKKv7FSn9q61F7CyzMOejfi5eRLIpTutadsE07JNNOS2e5ntqrVc2oQXxGX5Xp/DMgFrOGAAAAAAANN6+yy8Weq0i9fZZeLPVaQXM8zf0tn2ZQafar7kewAPNNIAAEXsLLMw56LSL2FlmYc9HpYfmaOlr+yM13tWdyXYZkAvRPgAAAAAADTevssvFnqtIvX2WXiz1WkFzPM39LZ9mUGn2q+5HsADzTSAABF7CyzMOei0i9hZZmHPR6WH5mjpa/sjNd7Vncl2GZAL0T4AAAAAAA03r7LLxZ6rTkuHzJEqRBBHH6ip5e6eMVf2Ktf5RT1Di3nzHtRTKxciWRc1Ta07ZtNVyaacnutjuarq1XBOcF8Rj+l6f0tCLqHFvPmPaahxbz5j2sHg8rQu6ufA0ctVqQ5y4loRdQ4t58x7TUOLefMe08HlaF3Vz4DlqtSHOXEtIvYWWZhz0NQ4t58x7UzmcyRNkRwQR+4q+PqnjFT8ipX+0b8XFyI5FLdNqStg23XJJJSW72M9t1brmlOD+Yy/S9P6cKAtZwwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH//2Q=='
// Asks one provider a tiny question about a picture, with the saved key, to prove that the key and the model work.
export async function testProvider(s: AiSettings, provider: Provider, model: string) {
  const started = Date.now()
  const { text } = await askVision(s, { provider, model }, 'Answer with JSON only.', 'What colour is the square in the middle of this picture? Return {"colour": string}.', TEST_IMAGE, 'image/jpeg', 40_000)
  return { ms: Date.now() - started, sawImage: /yellow|gold|amber|orange/i.test(text), answer: text.slice(0, 200) }
}

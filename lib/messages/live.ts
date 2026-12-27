import { createHmac } from 'node:crypto'

// Instant updates. Each person has a private channel on Supabase Realtime with a name nobody can guess, and the
// server drops a short note there: "something new in chat X". Never any content, not even encrypted: the browser
// then asks this site as before. Without Supabase, or when it is down, the chat falls back to checking every few seconds.
const base = () => (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '')
const key = () => (process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim()
const topicFor = (userId: number) => `a12-${createHmac('sha256', process.env.AUTH_SECRET ?? '').update(`alpha12-live|${userId}`).digest('hex').slice(0, 40)}`

export type Note = { k: 'msg'; c: string; u?: number } | { k: 'typing'; c: string; u: number } | { k: 'read'; c: string; u: number; id: number } | { k: 'call' }
export const liveFor = (userId: number) => base() && key() ? { url: `${base().replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(key())}&vsn=1.0.0`, topic: topicFor(userId) } : null

export async function poke(userIds: number[], note: Note) {
  if (!base() || !key() || !userIds.length) return false
  try {
    const res = await fetch(`${base()}/realtime/v1/api/broadcast`, {
      method: 'POST', headers: { apikey: key(), 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(4000),
      body: JSON.stringify({ messages: userIds.map(u => ({ topic: topicFor(u), event: 'note', payload: note })) }),
    })
    return res.ok
  } catch { return false }
}

import { liveFor } from '@/lib/messages/live'
import { incoming } from '@/lib/messages/calls'
import { fail, msgUser, noStore, state } from '@/lib/messages/server'

export async function GET() {
  try {
    const me = await msgUser()
    const [chats, call] = await Promise.all([state(me.id), incoming(me.id).catch(() => null)])
    return noStore({ ...chats, call, live: liveFor(me.id) })
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

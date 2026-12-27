import { liveFor } from '@/lib/messages/live'
import { groupCalls, incoming } from '@/lib/messages/calls'
import { fail, msgUser, noStore, state } from '@/lib/messages/server'

export async function GET() {
  try {
    const me = await msgUser()
    const [chats, call, groups] = await Promise.all([state(me.id), incoming(me.id).catch(() => null), groupCalls(me.id).catch(() => [])])
    return noStore({ ...chats, call, groups, live: liveFor(me.id) })
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

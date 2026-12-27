import { answerCall, endCall, iceServers, pollCall, startCall } from '@/lib/messages/calls'
import { MsgError, fail, msgUser, noStore } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

export async function GET() {
  try { return noStore(await iceServers(await msgUser())) } catch (error) { return fail(error) }
}
// { do: 'start' | 'answer' | 'poll' | 'end', id, … }
export async function POST(request: Request) {
  try {
    const me = await msgUser()
    const body = await readBody(request)
    switch (body.do) {
      case 'start': return noStore(await startCall(me, body))
      case 'answer': return noStore(await answerCall(me, body))
      case 'poll': return noStore(await pollCall(me, body))
      case 'end': return noStore(await endCall(me, body))
      default: throw new MsgError(400, 'That is not valid.')
    }
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

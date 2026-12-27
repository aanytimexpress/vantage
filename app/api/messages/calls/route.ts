import { answerCall, endCall, iceServers, joinGroup, leaveGroup, pollCall, pollGroup, signalGroup, startCall } from '@/lib/messages/calls'
import { MsgError, fail, msgUser, noStore } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

export async function GET() {
  try { return noStore(await iceServers(await msgUser())) } catch (error) { return fail(error) }
}
// { do: 'start' | 'answer' | 'poll' | 'end', id, … }, and for group calls 'gjoin' | 'gpoll' | 'gsignal' | 'gleave'
export async function POST(request: Request) {
  try {
    const me = await msgUser()
    const body = await readBody(request)
    switch (body.do) {
      case 'start': return noStore(await startCall(me, body))
      case 'answer': return noStore(await answerCall(me, body))
      case 'poll': return noStore(await pollCall(me, body))
      case 'end': return noStore(await endCall(me, body))
      case 'gjoin': return noStore(await joinGroup(me, body))
      case 'gpoll': return noStore(await pollGroup(me, body))
      case 'gsignal': return noStore(await signalGroup(me, body))
      case 'gleave': return noStore(await leaveGroup(me, body))
      default: throw new MsgError(400, 'That is not valid.')
    }
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

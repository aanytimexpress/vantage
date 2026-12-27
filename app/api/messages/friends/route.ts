import { fail, friends, msgUser, noStore, setFriend } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

// Everyone on the site is a friend by default; POST { userId, friend: false } unfriends, true adds them back.
export async function GET() {
  try {
    const me = await msgUser()
    return noStore({ friends: await friends(me.id) })
  } catch (error) { return fail(error) }
}
export async function POST(request: Request) {
  try {
    const me = await msgUser()
    const body = await readBody(request)
    await setFriend(me.id, body.userId as number, body.friend !== false)
    return noStore({ ok: true })
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

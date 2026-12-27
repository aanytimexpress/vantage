import { createConversation, fail, msgUser, noStore } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

export async function POST(request: Request) {
  try {
    const me = await msgUser()
    return noStore(await createConversation(me, await readBody(request)))
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

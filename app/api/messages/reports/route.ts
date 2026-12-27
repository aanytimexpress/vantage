import { fail, msgUser, noStore, report } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

export async function POST(request: Request) {
  try {
    const me = await msgUser()
    await report(me.id, await readBody(request))
    return noStore({ ok: true })
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

import { fail, markRead, msgUser, noStore } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

type Ctx = { params: Promise<{ id: string }> }
export async function POST(request: Request, { params }: Ctx) {
  try {
    const me = await msgUser()
    await markRead(me.id, (await params).id, await readBody(request))
    return noStore({ ok: true })
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

import { conversation, fail, msgUser, noStore, setMeta } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

type Ctx = { params: Promise<{ id: string }> }
export async function GET(_: Request, { params }: Ctx) {
  try {
    const me = await msgUser()
    return noStore(await conversation(me.id, (await params).id))
  } catch (error) { return fail(error) }
}
export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const me = await msgUser()
    await setMeta(me, (await params).id, await readBody(request))
    return noStore({ ok: true })
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

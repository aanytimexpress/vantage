import { fail, fillWraps, msgUser, noStore, rotate } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

type Ctx = { params: Promise<{ id: string }> }
export async function POST(request: Request, { params }: Ctx) {
  try {
    const me = await msgUser()
    const body = await readBody(request)
    if (body.action === 'fill') { await fillWraps(me, (await params).id, body); return noStore({ ok: true }) }
    return noStore(await rotate(me, (await params).id, body))
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

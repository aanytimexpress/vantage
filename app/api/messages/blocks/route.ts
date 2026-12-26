import { fail, msgUser, noStore, setBlock } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

export async function POST(request: Request) {
  try {
    const me = await msgUser()
    const body = await readBody(request)
    await setBlock(me.id, body.userId as number, body.block !== false)
    return noStore({ ok: true })
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

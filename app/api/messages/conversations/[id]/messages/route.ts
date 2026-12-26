import { fail, messages, msgUser, noStore, send } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

type Ctx = { params: Promise<{ id: string }> }
export async function GET(request: Request, { params }: Ctx) {
  try {
    const me = await msgUser()
    const url = new URL(request.url)
    const n = (k: string) => { const v = url.searchParams.get(k); return v && /^\d+$/.test(v) ? Number(v) : undefined }
    return noStore(await messages(me.id, (await params).id, { after: n('after'), before: n('before') }))
  } catch (error) { return fail(error) }
}
export async function POST(request: Request, { params }: Ctx) {
  try {
    const me = await msgUser()
    return noStore(await send(me, (await params).id, await readBody(request)))
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

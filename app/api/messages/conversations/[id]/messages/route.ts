import { deleteMessage, fail, messages, msgUser, noStore, pins, send, setPin } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

type Ctx = { params: Promise<{ id: string }> }
export async function GET(request: Request, { params }: Ctx) {
  try {
    const me = await msgUser()
    const url = new URL(request.url)
    const n = (k: string) => { const v = url.searchParams.get(k); return v && /^\d+$/.test(v) ? Number(v) : undefined }
    if (url.searchParams.has('pins')) return noStore({ pins: await pins(me.id, (await params).id) })
    return noStore(await messages(me.id, (await params).id, { after: n('after'), before: n('before'), n: n('n') }))
  } catch (error) { return fail(error) }
}
export async function POST(request: Request, { params }: Ctx) {
  try {
    const me = await msgUser()
    const id = (await params).id, body = await readBody(request)
    if (body.do === 'delete') { await deleteMessage(me, id, body); return noStore({ ok: true }) }
    if (body.do === 'pin') { await setPin(me, id, body.messageId, body.on !== false); return noStore({ ok: true }) }
    return noStore(await send(me, id, body))
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

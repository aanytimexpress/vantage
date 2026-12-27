import { fail, msgUser, noStore, r2Finish, r2Start } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

// Large files: { start: true, convId, size } gives signed upload addresses for R2; { uploadId, parts } finishes;
// { uploadId, abort: true } cancels. The file itself never comes here, only already-encrypted pieces go to R2.
export async function POST(request: Request) {
  try {
    const me = await msgUser()
    const body = await readBody(request)
    return noStore(body.start ? await r2Start(me.id, body) : await r2Finish(me.id, body))
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'
export const maxDuration = 60

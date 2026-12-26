import { fail, msgUser, myKeys, noStore, saveKeys } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

// My Messages keys: the public keys and the backup encrypted with my Chat PIN (only my browser can open it).
export async function GET() {
  try {
    const me = await msgUser()
    return noStore({ user: { id: me.id, name: me.name }, keys: await myKeys(me.id) })
  } catch (error) { return fail(error) }
}
export async function POST(request: Request) {
  try {
    const me = await msgUser()
    await saveKeys(me.id, await readBody(request))
    return noStore({ ok: true, keys: await myKeys(me.id) })
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

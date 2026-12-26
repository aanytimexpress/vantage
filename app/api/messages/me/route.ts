import { fail, msgUser, myKeys, noStore, pin4Status, saveKeys, waitingFor } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

// My ALPHA 12 keys: the public keys, the backups that only my passkeys or recovery key can open, and whether a
// 4-digit key is set (its backup is handed out only after the right digits, see /api/messages/pin4).
export async function GET() {
  try {
    const me = await msgUser()
    const [keys, pin4] = await Promise.all([myKeys(me.id), pin4Status(me.id)])
    // before setting up: who has already sent messages, so the setup screen can say so
    const waiting = keys ? [] : await waitingFor(me.id).catch(() => [])
    return noStore({ user: { id: me.id, name: me.name }, keys: keys ? { ...keys, pin4 } : null, waiting })
  } catch (error) { return fail(error) }
}
export async function POST(request: Request) {
  try {
    const me = await msgUser()
    await saveKeys(me.id, await readBody(request))
    const [keys, pin4] = await Promise.all([myKeys(me.id), pin4Status(me.id)])
    return noStore({ ok: true, keys: keys ? { ...keys, pin4 } : null })
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

import { fail, msgUser, noStore, pin4Open, pin4Remove, pin4Set, pin4Status } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

// The optional 4-digit key: GET says if one is set (and its salt); POST { action: 'set' | 'open' | 'remove' }.
export async function GET() {
  try { const me = await msgUser(); return noStore(await pin4Status(me.id)) } catch (error) { return fail(error) }
}
export async function POST(request: Request) {
  try {
    const me = await msgUser()
    const body = await readBody(request)
    if (body.action === 'set') { await pin4Set(me.id, body); return noStore({ ok: true }) }
    if (body.action === 'open') return noStore(await pin4Open(me.id, body))
    if (body.action === 'remove') { await pin4Remove(me.id); return noStore({ ok: true }) }
    return noStore({ error: 'Unknown action.' }, 400)
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

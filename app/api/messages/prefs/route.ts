import { fail, msgUser, noStore, prefsFor, savePrefs } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

// ALPHA 12 settings: GET gives my settings, per-chat settings and how much I've sent; POST { prefs } or { convId, chat }.
export async function GET() {
  try {
    const me = await msgUser()
    return noStore(await prefsFor(me.id))
  } catch (error) { return fail(error) }
}
export async function POST(request: Request) {
  try {
    const me = await msgUser()
    await savePrefs(me.id, await readBody(request))
    return noStore({ ok: true })
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

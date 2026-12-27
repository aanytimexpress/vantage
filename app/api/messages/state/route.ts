import { fail, msgUser, noStore, state } from '@/lib/messages/server'

export async function GET() {
  try {
    const me = await msgUser()
    return noStore(await state(me.id))
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

import { fail, msgUser, noStore, rotate } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

type Ctx = { params: Promise<{ id: string }> }
export async function POST(request: Request, { params }: Ctx) {
  try {
    const me = await msgUser()
    return noStore(await rotate(me, (await params).id, await readBody(request)))
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

import { addMembers, fail, msgUser, noStore, removeMember } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'

type Ctx = { params: Promise<{ id: string }> }
export async function POST(request: Request, { params }: Ctx) {
  try {
    const me = await msgUser()
    await addMembers(me, (await params).id, (await readBody(request)).userIds)
    return noStore({ ok: true })
  } catch (error) { return fail(error) }
}
// ?user=ID removes someone (group admin); your own id leaves the group.
export async function DELETE(request: Request, { params }: Ctx) {
  try {
    const me = await msgUser()
    await removeMember(me, (await params).id, Number(new URL(request.url).searchParams.get('user')))
    return noStore({ ok: true })
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

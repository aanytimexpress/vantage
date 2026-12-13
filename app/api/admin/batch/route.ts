import { NextResponse } from 'next/server'
import { readBody, str } from '@/lib/auth-route'
import { decideBatch, grantBatch, listBatchRequests, removeBatch } from '@/lib/batch-access'
import { logActivity } from '@/lib/extras'
import { notify } from '@/lib/notifications'
import { currentUser, isAdmin } from '@/lib/session'
import { findUserByEmail, findUserById, normalizeEmail } from '@/lib/users'

export const dynamic = 'force-dynamic'
const oops = (error: unknown) => (console.error('Batch admin action failed', error), NextResponse.json({ error: 'Something went wrong.' }, { status: 500 }))

// Admins can see the requests; only the super admin approves, turns down, adds or removes people.
export async function GET() {
  const me = await currentUser()
  if (!me || !isAdmin(me.role)) return NextResponse.json({ error: 'Admins only.' }, { status: 403 })
  try { return NextResponse.json({ requests: await listBatchRequests() }) } catch (error) { return oops(error) }
}

// { userId, status: 'approved' | 'rejected' }
export async function PATCH(request: Request) {
  const me = await currentUser()
  if (me?.role !== 'super_admin') return NextResponse.json({ error: 'Only the super admin can change Batch access.' }, { status: 403 })
  const body = await readBody(request)
  const userId = Number(body.userId)
  const status = body.status === 'approved' ? 'approved' : body.status === 'rejected' ? 'rejected' : null
  if (!userId || !status) return NextResponse.json({ error: 'Nothing to change.' }, { status: 400 })
  try {
    if (!(await decideBatch(userId, status, me.name))) return NextResponse.json({ error: 'That request is gone.' }, { status: 404 })
    const user = await findUserById(userId)
    await logActivity(me, status === 'approved' ? 'Gave Batch access' : 'Turned down Batch access', user ? `${user.name} (${user.email})` : String(userId))
    await notify(status === 'approved'
      ? { audience: 'user', userId, kind: 'batch_decision', title: 'You can now use Batch', body: 'Your request was approved. Open Batch to make Adobe Stock template CSVs.', link: '/batch', data: { status }, createdBy: me.id }
      : { audience: 'user', userId, kind: 'batch_decision', title: 'Your Batch request was not approved', body: 'You can send a new request from the Batch page.', link: '/batch', data: { status }, createdBy: me.id })
    return NextResponse.json({ ok: true })
  } catch (error) { return oops(error) }
}

// { email }: give access straight away to someone who has already signed up.
export async function POST(request: Request) {
  const me = await currentUser()
  if (me?.role !== 'super_admin') return NextResponse.json({ error: 'Only the super admin can change Batch access.' }, { status: 403 })
  const email = normalizeEmail(str((await readBody(request)).email))
  try {
    const user = email ? await findUserByEmail(email) : null
    if (!user) return NextResponse.json({ error: 'No account with this email. They need to sign up on the site first.' }, { status: 404 })
    await grantBatch(user, me.name)
    await logActivity(me, 'Gave Batch access', `${user.name} (${user.email})`)
    await notify({ audience: 'user', userId: user.id, kind: 'batch_decision', title: 'You can now use Batch', body: 'Open Batch to make Adobe Stock template CSVs.', link: '/batch', data: { status: 'approved' }, createdBy: me.id })
    return NextResponse.json({ ok: true })
  } catch (error) { return oops(error) }
}

// ?userId=: take access away (they can ask again later).
export async function DELETE(request: Request) {
  const me = await currentUser()
  if (me?.role !== 'super_admin') return NextResponse.json({ error: 'Only the super admin can change Batch access.' }, { status: 403 })
  const userId = Number(new URL(request.url).searchParams.get('userId'))
  if (!userId) return NextResponse.json({ error: 'Nothing to remove.' }, { status: 400 })
  try {
    const user = await findUserById(userId)
    await removeBatch(userId)
    await logActivity(me, 'Removed Batch access', user ? `${user.name} (${user.email})` : String(userId))
    return NextResponse.json({ ok: true })
  } catch (error) { return oops(error) }
}

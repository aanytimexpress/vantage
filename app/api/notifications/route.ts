import { NextResponse } from 'next/server'
import { readBody, str } from '@/lib/auth-route'
import { logActivity } from '@/lib/extras'
import { listBatchRequests } from '@/lib/batch-access'
import { addNote, deleteNote, notesFor, syncAutoNotes } from '@/lib/notifications'
import { currentUser } from '@/lib/session'

export const dynamic = 'force-dynamic'
const oops = (error: unknown) => (console.error('Notifications failed', error), NextResponse.json({ error: 'Something went wrong.' }, { status: 500 }))

// The bell: what this visitor may see (guests get the public ones) and when they last looked.
export async function GET() {
  const me = await currentUser().catch(() => null)
  // New guides, tools and software are announced automatically (throttled to once every few minutes).
  await syncAutoNotes().catch(error => console.error('Auto notifications failed', error))
  try {
    const admin = me?.role === 'admin' || me?.role === 'super_admin'
    const [{ notes, seenAt, reads }, requests] = await Promise.all([
      notesFor(me),
      admin ? listBatchRequests().catch(() => []) : Promise.resolve([]),
    ])
    // Admins also get every Batch request still waiting for an answer, old ones included.
    const pending = requests.filter(r => r.status === 'pending').map(r => ({ userId: r.userId, name: r.name, email: r.email, accountName: r.accountName, requestedAt: r.requestedAt }))
    return NextResponse.json({ notes, seenAt, reads, pending, signedIn: Boolean(me), role: me?.role ?? null })
  } catch (error) { return oops(error) }
}

// Super admin: post a notification. { title, body?, link?, audience?: 'all' | 'admins' }
// (The full composer with categories, one-person notes and scheduling is /api/admin/notifications.)
export async function POST(request: Request) {
  const me = await currentUser()
  if (me?.role !== 'super_admin') return NextResponse.json({ error: 'Only the super admin can post notifications.' }, { status: 403 })
  const body = await readBody(request)
  const title = str(body.title).trim()
  const text = str(body.body).trim()
  const link = str(body.link).trim()
  if (title.length < 2) return NextResponse.json({ error: 'Write a title.' }, { status: 400 })
  if (link && !/^(\/|https:\/\/)/.test(link)) return NextResponse.json({ error: 'The link must start with / or https://' }, { status: 400 })
  try {
    const id = await addNote({ audience: body.audience === 'admins' ? 'admins' : 'all', kind: 'announcement', category: 'announcement', title, body: text, link, createdBy: me.id })
    await logActivity(me, 'Posted a notification', title).catch(() => {})
    return NextResponse.json({ ok: true, id })
  } catch (error) { return oops(error) }
}

// Super admin: remove one. ?id=
export async function DELETE(request: Request) {
  const me = await currentUser()
  if (me?.role !== 'super_admin') return NextResponse.json({ error: 'Only the super admin can remove notifications.' }, { status: 403 })
  const id = Number(new URL(request.url).searchParams.get('id'))
  if (!id) return NextResponse.json({ error: 'Nothing to remove.' }, { status: 400 })
  try { await deleteNote(id); return NextResponse.json({ ok: true }) } catch (error) { return oops(error) }
}

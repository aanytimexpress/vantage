import { NextResponse } from 'next/server'
import { readBody, str } from '@/lib/auth-route'
import { logActivity } from '@/lib/extras'
import { addNote, allNotes, CATEGORIES, deleteNote, type Audience, type Category } from '@/lib/notifications'
import { currentUser, isAdmin } from '@/lib/session'
import { findUserByEmail, normalizeEmail } from '@/lib/users'

export const dynamic = 'force-dynamic'
const oops = (error: unknown) => (console.error('Admin notifications failed', error), NextResponse.json({ error: 'Something went wrong.' }, { status: 500 }))
const AUDIENCES: Audience[] = ['all', 'users', 'admins', 'user']

// Admins: every notification, scheduled ones included.
export async function GET() {
  const me = await currentUser()
  if (!me || !isAdmin(me.role)) return NextResponse.json({ error: 'Admins only.' }, { status: 403 })
  try { return NextResponse.json({ notes: await allNotes() }) } catch (error) { return oops(error) }
}

// Admins: send a notification. { title, body?, link?, category, audience, email? (for one person), publishAt? (ISO) }
export async function POST(request: Request) {
  const me = await currentUser()
  if (!me || !isAdmin(me.role)) return NextResponse.json({ error: 'Admins only.' }, { status: 403 })
  const body = await readBody(request)
  const title = str(body.title).trim()
  const text = str(body.body).trim()
  const link = str(body.link).trim()
  const category = (CATEGORIES as string[]).includes(str(body.category)) && body.category !== 'account' ? body.category as Category : 'announcement'
  const audience = (AUDIENCES as string[]).includes(str(body.audience)) ? body.audience as Audience : 'all'
  if (title.length < 2) return NextResponse.json({ error: 'Write a title.' }, { status: 400 })
  if (link && !/^(\/|https:\/\/)/.test(link)) return NextResponse.json({ error: 'The link must start with / or https://' }, { status: 400 })
  let publishAt: Date | null = null
  if (str(body.publishAt)) {
    publishAt = new Date(str(body.publishAt))
    if (Number.isNaN(publishAt.getTime())) return NextResponse.json({ error: 'That schedule time is not valid.' }, { status: 400 })
    if (publishAt.getTime() <= Date.now() + 30_000) publishAt = null // in the past or right now: send now
  }
  try {
    let userId: number | null = null
    if (audience === 'user') {
      const user = await findUserByEmail(normalizeEmail(str(body.email)))
      if (!user) return NextResponse.json({ error: 'No account has that email.' }, { status: 400 })
      userId = user.id
    }
    const id = await addNote({ audience, userId, kind: 'announcement', category, title, body: text, link, createdBy: me.id, publishAt })
    await logActivity(me, publishAt ? 'Scheduled a notification' : 'Sent a notification', title).catch(() => {})
    return NextResponse.json({ ok: true, id })
  } catch (error) { return oops(error) }
}

// Admins: remove one. ?id=
export async function DELETE(request: Request) {
  const me = await currentUser()
  if (!me || !isAdmin(me.role)) return NextResponse.json({ error: 'Admins only.' }, { status: 403 })
  const id = Number(new URL(request.url).searchParams.get('id'))
  if (!id) return NextResponse.json({ error: 'Nothing to remove.' }, { status: 400 })
  try {
    await deleteNote(id)
    await logActivity(me, 'Removed a notification', `#${id}`).catch(() => {})
    return NextResponse.json({ ok: true })
  } catch (error) { return oops(error) }
}

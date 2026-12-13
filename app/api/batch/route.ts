import { NextResponse } from 'next/server'
import { readBody, str } from '@/lib/auth-route'
import { batchAccessFor, requestBatchAccess } from '@/lib/batch-access'
import { logActivity } from '@/lib/extras'
import { notify } from '@/lib/notifications'
import { currentUser } from '@/lib/session'
import { isValidEmail, normalizeEmail } from '@/lib/users'

export const dynamic = 'force-dynamic'

// The visitor's Batch access: signed out, none, pending, approved, rejected or admin.
export async function GET() {
  const me = await currentUser().catch(() => null)
  if (!me) return NextResponse.json({ signedIn: false, access: 'none' })
  try {
    return NextResponse.json({ signedIn: true, user: { name: me.name, email: me.email }, access: await batchAccessFor(me) })
  } catch (error) {
    console.error('Batch access check failed', error)
    return NextResponse.json({ error: 'Something went wrong. Try again in a minute.' }, { status: 500 })
  }
}

// Ask for access with a name and email. Needs a signed-up account (proxy.ts answers 401 otherwise).
export async function POST(request: Request) {
  const me = await currentUser()
  if (!me) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const body = await readBody(request)
  const name = str(body.name).trim().slice(0, 80)
  const email = normalizeEmail(str(body.email))
  if (name.length < 2) return NextResponse.json({ error: 'Enter your name.' }, { status: 400 })
  if (!isValidEmail(email)) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
  try {
    const access = await batchAccessFor(me)
    if (access === 'admin' || access === 'approved') return NextResponse.json({ access })
    await requestBatchAccess(me.id, name, email)
    await logActivity(me, 'Asked for Batch access', `${name} (${email})`).catch(() => {})
    await notify({ audience: 'admins', kind: 'batch_request', title: `${name} asked for Batch access`, body: email, link: '/admin#batch', data: { userId: me.id }, createdBy: me.id })
    return NextResponse.json({ access: 'pending' })
  } catch (error) {
    console.error('Batch access request failed', error)
    return NextResponse.json({ error: 'Something went wrong. Try again in a minute.' }, { status: 500 })
  }
}

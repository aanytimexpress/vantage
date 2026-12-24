import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { readBody, str } from '@/lib/auth-route'
import { logActivity } from '@/lib/extras'
import { currentUser } from '@/lib/session'
import { checkPin, passCookie, passValid, PASS_HOURS, pinIsSet, setPin, STUDIO_BASE, STUDIO_PASS_COOKIE, validPin } from '@/lib/studio'

// Template Studio PIN lock. Super admin only: set the PIN once, then unlock with it for 12 hours.
const deny = () => NextResponse.json({ error: 'Only the super admin can open the Template Studio.' }, { status: 403 })

export async function GET() {
  const me = await currentUser()
  if (me?.role !== 'super_admin') return deny()
  const unlocked = passValid((await cookies()).get(STUDIO_PASS_COOKIE)?.value, me.id)
  return NextResponse.json({ pinSet: await pinIsSet(), studio: STUDIO_BASE, unlocked })
}

export async function POST(request: Request) {
  const me = await currentUser()
  if (me?.role !== 'super_admin') return deny()
  const body = await readBody(request)
  const action = str(body.action)
  const jar = await cookies()
  try {
    if (action === 'lock') {
      jar.delete(STUDIO_PASS_COOKIE)
      return NextResponse.json({ ok: true })
    }
    if (action === 'set') {
      if (await pinIsSet()) return NextResponse.json({ error: 'A PIN is already set. Use Change PIN.' }, { status: 409 })
      if (!validPin(body.pin)) return NextResponse.json({ error: 'The PIN must be 4 to 8 digits.' }, { status: 400 })
      await setPin(body.pin)
      await logActivity(me, 'Set the Template Studio PIN', '')
    } else if (action === 'change') {
      if (!validPin(body.newPin)) return NextResponse.json({ error: 'The new PIN must be 4 to 8 digits.' }, { status: 400 })
      const r = await checkPin(str(body.pin))
      if (!r.ok) return NextResponse.json({ error: r.lockedFor ? `Too many wrong PINs. Try again in ${r.lockedFor} min.` : 'The current PIN is wrong.' }, { status: 401 })
      await setPin(body.newPin)
      await logActivity(me, 'Changed the Template Studio PIN', '')
    } else if (action === 'unlock') {
      const r = await checkPin(str(body.pin))
      if (!r.ok) return NextResponse.json({ error: r.lockedFor ? `Too many wrong PINs. Try again in ${r.lockedFor} min.` : 'Wrong PIN.' }, { status: 401 })
    } else return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
    jar.set(STUDIO_PASS_COOKIE, passCookie(me.id), { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: PASS_HOURS * 3600 })
    return NextResponse.json({ ok: true, studio: STUDIO_BASE })
  } catch (error) {
    console.error('Studio PIN action failed', error)
    return NextResponse.json({ error: 'Something went wrong.' }, { status: 500 })
  }
}

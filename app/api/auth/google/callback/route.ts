import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { finishGoogle, GOOGLE_COOKIE } from '@/lib/google'
import { startSession } from '@/lib/session'
import { getProfileExtras, logActivity, setAvatar } from '@/lib/extras'
import { getSite } from '@/lib/site'
import { AuthError, findUserByEmail, linkSupabaseUser } from '@/lib/users'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const origin = url.origin
  const back = (error: string) => NextResponse.redirect(`${origin}/login?error=${error}`)

  const problem = url.searchParams.get('error')
  if (problem) {
    console.error('Google sign-in returned an error', problem, url.searchParams.get('error_description'))
    return back(problem === 'access_denied' ? 'cancelled' : 'provider')
  }

  const jar = await cookies()
  const pending = jar.get(GOOGLE_COOKIE)?.value
  jar.delete({ name: GOOGLE_COOKIE, path: '/api/auth/google' })
  const next = jar.get('dx_next')?.value ?? ''
  jar.delete({ name: 'dx_next', path: '/api/auth/google' })
  const code = url.searchParams.get('code')
  if (!code || !pending) return back('expired')

  try {
    const profile = await finishGoogle(code, pending, url.searchParams.get('state'), origin)
    if (!(await getSite()).allowSignup && !(await findUserByEmail(profile.email))) return back('closed')
    const user = await linkSupabaseUser(profile.email, profile.name, profile.id)
    // The Google photo is only a start: a photo someone already has here stays.
    if (profile.avatarUrl && !(await getProfileExtras(user.id).catch(() => null))?.avatarUrl) await setAvatar(user.id, profile.avatarUrl).catch(() => {})
    await startSession(user)
    await logActivity(user, 'Signed in with Google')
    const target = next.startsWith('/') && !next.startsWith('//') ? next : '/'
    return NextResponse.redirect(`${origin}${target}`)
  } catch (error) {
    if (error instanceof AuthError && error.status === 403) return back('blocked')
    console.error('Google sign-in failed', error)
    return back('failed')
  }
}
export const dynamic = 'force-dynamic'

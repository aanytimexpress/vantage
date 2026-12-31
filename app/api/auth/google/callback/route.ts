import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { finishGoogle, finishGoogleToken, GOOGLE_COOKIE, type GoogleProfile } from '@/lib/google'
import { startSession } from '@/lib/session'
import { APP_COOKIE, createHandoff, validChallenge } from '@/lib/app-handoff'
import { getProfileExtras, logActivity, setAvatar } from '@/lib/extras'
import { getSite } from '@/lib/site'
import { AuthError, findUserByEmail, linkSupabaseUser } from '@/lib/users'
import { allow, clientIp } from '@/lib/rate-limit'

type Answer = { error: string | null; detail: string | null; finish: ((cookie: string, origin: string) => Promise<GoogleProfile>) | null }

// Google posts the signed ID token here (the normal way).
export async function POST(request: Request) {
  const f = await request.formData().catch(() => new FormData())
  const get = (k: string) => { const v = f.get(k); return typeof v === 'string' ? v : null }
  const token = get('id_token')
  return complete(request, { error: get('error'), detail: get('error_description'), finish: token ? cookie => finishGoogleToken(token, cookie, get('state') ?? '') : null })
}

// The older ways (code with a secret, or through Supabase) come back with a normal link.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams, code = q.get('code')
  return complete(request, { error: q.get('error'), detail: q.get('error_description'), finish: code ? (cookie, origin) => finishGoogle(code, cookie, q.get('state'), origin) : null })
}

async function complete(request: Request, { error: problem, detail, finish }: Answer) {
  const origin = new URL(request.url).origin
  // 303: the browser opens the next page with a normal GET, also after a POST.
  const back = (error: string) => NextResponse.redirect(`${origin}/login?error=${error}`, 303)

  if (problem) {
    console.error('Google sign-in returned an error', problem, detail)
    return back(problem === 'access_denied' ? 'cancelled' : 'provider')
  }

  const jar = await cookies()
  const pending = jar.get(GOOGLE_COOKIE)?.value
  jar.delete({ name: GOOGLE_COOKIE, path: '/api/auth/google' })
  const next = jar.get('dx_next')?.value ?? ''
  jar.delete({ name: 'dx_next', path: '/api/auth/google' })
  const app = jar.get(APP_COOKIE)?.value
  if (app) jar.delete({ name: APP_COOKIE, path: '/api/auth/google' })
  if (!finish || !pending) return back('expired')

  try {
    const profile = await finish(pending, origin)
    const known = await findUserByEmail(profile.email)
    if (!(await getSite()).allowSignup && !known) return back('closed')
    // New accounts: a few an hour from one address, so nobody can make piles of accounts.
    if (!known && !(await allow(`signup:${clientIp(request)}`, 5, 3600))) return back('busy')
    const user = await linkSupabaseUser(profile.email, profile.name, profile.id)
    // The Google photo is only a start: a photo someone already has here stays.
    if (profile.avatarUrl && !(await getProfileExtras(user.id).catch(() => null))?.avatarUrl) await setAvatar(user.id, profile.avatarUrl).catch(() => {})
    const target = next.startsWith('/') && !next.startsWith('//') ? next : '/'
    if (validChallenge(app)) {
      // The Android app: hand the sign-in back to it instead of signing in this browser tab.
      const code = await createHandoff(user.id, app, target)
      await logActivity(user, 'Signed in with Google (app)')
      return NextResponse.redirect(`${origin}/api/auth/app-return?code=${code}`, 303)
    }
    await startSession(user)
    await logActivity(user, 'Signed in with Google')
    return NextResponse.redirect(`${origin}${target}`, 303)
  } catch (error) {
    if (error instanceof AuthError && error.status === 403) return back('blocked')
    console.error('Google sign-in failed', error)
    return back('failed')
  }
}
export const dynamic = 'force-dynamic'

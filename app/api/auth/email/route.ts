import { NextResponse } from 'next/server'
import { logActivity } from '@/lib/extras'
import { applyVerifyCode, checkResetCode, confirmReset, firebaseReady, FirebaseError, firebaseResendVerification, firebaseSendReset, firebaseSignIn, firebaseSignUp } from '@/lib/firebase-auth'
import { googleReady, siteBase } from '@/lib/google'
import { startSession } from '@/lib/session'
import { allow, clientIp } from '@/lib/rate-limit'
import { getSite } from '@/lib/site'
import { AuthError, checkNotBlocked, endAllSessions, findUserByEmail, isValidEmail, normalizeEmail, passwordProblem, signInWithGoogle } from '@/lib/users'

// Email + password sign up / sign in through Firebase. Nobody gets in until their email is verified.
// One email is one account: people who used Google sign-in before keep their account by signing up with the same email.
export async function GET() {
  return NextResponse.json({ enabled: firebaseReady(), google: googleReady() })
}

export async function POST(request: Request) {
  const b = await request.json().catch(() => ({})) as { action?: string; email?: string; password?: string; name?: string; next?: string }
  const email = normalizeEmail(typeof b.email === 'string' ? b.email : '')
  const password = typeof b.password === 'string' ? b.password : ''
  const site = siteBase(new URL(request.url).origin)
  const continueUrl = `${site}/login?verified=1`
  const oobCode = typeof (b as { oobCode?: unknown }).oobCode === 'string' ? (b as { oobCode: string }).oobCode.slice(0, 400) : ''
  try {
    // Links from the branded emails land on /login/action, which finishes here.
    if (b.action === 'verify-code') {
      const verified = await applyVerifyCode(oobCode)
      return NextResponse.json({ ok: true, email: verified })
    }
    if (b.action === 'check-reset') return NextResponse.json({ ok: true, email: await checkResetCode(oobCode) })
    if (b.action === 'confirm-reset') {
      const weak = passwordProblem(password)
      if (weak) return NextResponse.json({ error: weak }, { status: 400 })
      const resetEmail = await confirmReset(oobCode, password)
      // A new password signs the account out on every device (someone may have known the old one).
      const resetUser = resetEmail ? await findUserByEmail(normalizeEmail(resetEmail)) : null
      if (resetUser) await endAllSessions(resetUser.id).catch(() => {})
      return NextResponse.json({ ok: true, email: resetEmail })
    }
    if (!isValidEmail(email)) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
    // Slows down password guessing and mass sign-ups from one address.
    const ip = clientIp(request)
    const limited = b.action === 'signin' ? !(await allow(`signin:${ip}`, 30, 600))
      : b.action === 'signup' ? !(await allow(`signup:${ip}`, 5, 3600))
      : (b.action === 'reset' || b.action === 'resend') ? !(await allow(`mail:${ip}`, 10, 3600)) : false
    if (limited) return NextResponse.json({ error: 'Too many tries from this connection. Please wait a little and try again.' }, { status: 429 })

    if (b.action === 'reset') {
      const result = await firebaseSendReset(email, site)
      // Someone who used Google sign-in before has an account here but no password yet: tell them how to set one,
      // instead of promising an email that can't be sent. Unknown emails get the usual answer.
      if (result === 'missing' && await findUserByEmail(email)) return NextResponse.json({ ok: true, code: 'no_password', message: 'This email has no password yet (it signed in with Google before). Use “Continue with Google”, or choose “Create account” with this same email to add a password: your account, role and data stay the same.' })
      return NextResponse.json({ ok: true, message: 'If an account exists for that address, a password reset link is on its way. It can take a few minutes; check your inbox and spam folder.' })
    }

    if (b.action === 'signup') {
      const name = (typeof b.name === 'string' ? b.name : '').trim().replace(/\s+/g, ' ').slice(0, 80)
      if (name.length < 2) return NextResponse.json({ error: 'Enter your full name.' }, { status: 400 })
      const weak = passwordProblem(password)
      if (weak) return NextResponse.json({ error: weak }, { status: 400 })
      await checkNotBlocked(email)
      if (!(await getSite()).allowSignup && !(await findUserByEmail(email))) return NextResponse.json({ error: 'New accounts are closed right now. Ask the admin to add your email.' }, { status: 403 })
      await firebaseSignUp(email, password, name, continueUrl)
      return NextResponse.json({ ok: true, message: `We sent a verification link to ${email}. Open it, then come back and sign in.` })
    }

    if (b.action === 'resend') {
      const sent = await firebaseResendVerification(email, password, continueUrl)
      return NextResponse.json({ ok: true, message: sent ? `A new verification link is on its way to ${email}.` : 'Your email is already verified. You can sign in now.' })
    }

    if (b.action === 'signin') {
      const f = await firebaseSignIn(email, password)
      if (!f.verified) return NextResponse.json({ error: 'Verify your email first: open the link we sent you, then sign in again.', code: 'unverified' }, { status: 403 })
      if (!(await getSite()).allowSignup && !(await findUserByEmail(f.email))) return NextResponse.json({ error: 'New accounts are closed right now. Ask the admin to add your email.' }, { status: 403 })
      const user = await signInWithGoogle(f.email, f.name || f.email.split('@')[0])
      await startSession(user)
      await logActivity(user, 'Signed in with email')
      const next = typeof b.next === 'string' && b.next.startsWith('/') && !b.next.startsWith('//') ? b.next : '/'
      return NextResponse.json({ ok: true, next })
    }
    return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
  } catch (error) {
    if (error instanceof FirebaseError) return NextResponse.json({ error: error.message, code: error.code }, { status: error.status })
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('Email sign-in failed', error)
    return NextResponse.json({ error: 'Something went wrong. Try again in a minute.' }, { status: 500 })
  }
}
export const dynamic = 'force-dynamic'

// Supabase Auth over its REST API (no SDK). Keys come from the Vercel Supabase integration.
// Accounts are created already confirmed with the service role key, so sign up needs no email.
import { AuthError } from './users'

function config() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
  const anon = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  if (!url || !anon || !service) throw new Error('Supabase keys are not set')
  return { url, anon, service }
}

type SbUser = { id: string; email?: string; user_metadata?: { name?: string } }

async function call(path: string, init: RequestInit & { key: 'anon' | 'service'; bearer?: string }) {
  const { url, anon, service } = config()
  const key = init.key === 'service' ? service : anon
  const response = await fetch(`${url}/auth/v1${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${init.bearer ?? key}` },
    cache: 'no-store',
  })
  const body = await response.json().catch(() => ({})) as Record<string, unknown>
  return { ok: response.ok, status: response.status, body }
}
const message = (body: Record<string, unknown>) => String(body.msg ?? body.message ?? body.error_description ?? body.error ?? '')
const code = (body: Record<string, unknown>) => String(body.error_code ?? body.code ?? '')

export async function sbSignUp(email: string, password: string, name: string): Promise<SbUser> {
  const result = await call('/admin/users', { method: 'POST', key: 'service', body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { name } }) })
  if (result.ok) return result.body as SbUser
  if (code(result.body) === 'email_exists' || /already/i.test(message(result.body))) throw new AuthError(409, 'This email already has an account. Sign in instead.')
  if (code(result.body) === 'weak_password') throw new AuthError(400, 'That password is too weak. Use at least 8 characters with letters and numbers.')
  throw new Error(`Supabase sign up failed: ${result.status} ${message(result.body)}`)
}

export async function sbSignIn(email: string, password: string): Promise<SbUser> {
  const result = await call('/token?grant_type=password', { method: 'POST', key: 'anon', body: JSON.stringify({ email, password }) })
  if (result.ok) return (result.body.user ?? {}) as SbUser
  if (result.status === 400 || result.status === 401) throw new AuthError(401, 'Email or password is wrong.')
  if (result.status === 429) throw new AuthError(429, 'Too many tries. Wait a few minutes and try again.')
  throw new Error(`Supabase sign in failed: ${result.status} ${message(result.body)}`)
}

// Sends Supabase's reset email. Its free email service is limited, so failures get a clear message.
export async function sbSendReset(email: string, redirectTo: string) {
  const result = await call(`/recover?redirect_to=${encodeURIComponent(redirectTo)}`, { method: 'POST', key: 'anon', body: JSON.stringify({ email }) })
  if (result.ok) return
  const why = `${code(result.body)} ${message(result.body)}`
  if (/rate|429/i.test(why) || result.status === 429) throw new AuthError(429, 'The reset email limit was reached for now. Try again in an hour, or ask an admin to reset your password.')
  if (/not.?authorized/i.test(why)) throw new AuthError(400, 'The reset email couldn’t be sent to this address. Ask an admin to reset your password from the admin panel.')
  throw new Error(`Supabase reset failed: ${result.status} ${why}`)
}

// Sets a new password with the one-time access token from the reset email link.
export async function sbFinishReset(accessToken: string, password: string): Promise<SbUser> {
  const result = await call('/user', { method: 'PUT', key: 'anon', bearer: accessToken, body: JSON.stringify({ password }) })
  if (result.ok) return result.body as SbUser
  if (result.status === 401 || result.status === 403) throw new AuthError(400, 'This reset link has expired. Ask for a new one.')
  if (code(result.body) === 'same_password') throw new AuthError(400, 'Choose a password different from your old one.')
  throw new Error(`Supabase password update failed: ${result.status} ${message(result.body)}`)
}

export async function sbAdminSetPassword(userId: string, password: string) {
  const result = await call(`/admin/users/${userId}`, { method: 'PUT', key: 'service', body: JSON.stringify({ password }) })
  if (!result.ok) throw new Error(`Supabase admin password update failed: ${result.status} ${message(result.body)}`)
}

export async function sbAdminDelete(userId: string) {
  const result = await call(`/admin/users/${userId}`, { method: 'DELETE', key: 'service' })
  if (!result.ok && result.status !== 404) throw new Error(`Supabase delete failed: ${result.status} ${message(result.body)}`)
}

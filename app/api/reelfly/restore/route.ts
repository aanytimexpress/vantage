import { cleanEmail, cleanTrx, json, cors, finishEmailRestore, restoreByTrx, startEmailRestore, validIid } from '@/lib/reelfly'
import { allow, clientIp } from '@/lib/rate-limit'
export const dynamic = 'force-dynamic'
export async function OPTIONS() { return new Response(null, { headers: cors }) }
// Restore Premium on this ReelFly: with the Transaction ID of the payment, or with the buyer's email, which first
// gets a 6-digit code ({ email } sends it, { email, code } finishes).
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { iid?: unknown; email?: unknown; trx?: unknown; code?: unknown }
  const raw = typeof body.trx === 'string' ? body.trx : typeof body.email === 'string' ? body.email : ''
  const email = raw.includes('@') ? cleanEmail(raw) : ''
  const trx = email ? '' : cleanTrx(raw)
  const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '').slice(0, 6) : ''
  if (!validIid(body.iid) || (!email && !trx)) return json({ error: 'Enter the Transaction ID of your payment (or the email you gave).' }, 400)
  if (!(await allow(`reelfly-restore:${clientIp(request)}`, 20, 3600))) return json({ error: 'Too many tries. Please wait an hour and try again.' }, 429)
  try {
    if (email && !code) {
      await startEmailRestore(email, body.iid)
      return json({ codeSent: true, message: 'If this email bought Premium, a 6-digit code is on its way to it. Enter the code to restore.' })
    }
    const r = trx ? await restoreByTrx(trx, body.iid) : await finishEmailRestore(email, body.iid, code)
    return r.ok ? json({ premium: true, token: r.token }) : json({ error: r.reason }, 404)
  } catch (e) { console.error('reelfly restore failed', e); return json({ error: 'Try again later.' }, 500) }
}

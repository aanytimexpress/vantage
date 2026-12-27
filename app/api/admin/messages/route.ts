import { adminAction, adminOverview, adminUser, fail, noStore } from '@/lib/messages/server'
import { readBody } from '@/lib/auth-route'
import { announceBatch, announceMail, announceStatus, announceTest } from '@/lib/messages/announce'
import { SUPER_ADMIN_EMAIL } from '@/lib/users'

// Admin view of Messages: counts, storage, reports and bans. No message text, file or group name is here: the
// server can't read them.
export async function GET() {
  try {
    await adminUser()
    return noStore(await adminOverview())
  } catch (error) { return fail(error) }
}
export async function POST(request: Request) {
  try {
    const admin = await adminUser()
    const body = await readBody(request)
    // The announcement email to every account: status and a preview for admins; sending is for the super admin.
    if (body.action === 'announce-status') return noStore({ ...(await announceStatus()), preview: announceMail(admin.name, admin.id).html })
    if (body.action === 'announce-test') return noStore(await announceTest(admin))
    if (body.action === 'announce-send') {
      if (admin.role !== 'super_admin' && admin.email !== SUPER_ADMIN_EMAIL) return noStore({ error: 'Only the super admin can send this.' }, 403)
      return noStore(await announceBatch())
    }
    await adminAction(admin, body)
    return noStore({ ok: true })
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'
export const maxDuration = 60

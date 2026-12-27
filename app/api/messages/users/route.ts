import { fail, msgUser, noStore, pubkeys, searchUsers } from '@/lib/messages/server'

// ?q= finds people who use Messages (names only); ?keys=12:fp,34:fp gives public keys for checking signatures.
export async function GET(request: Request) {
  try {
    const me = await msgUser()
    const url = new URL(request.url)
    const keys = url.searchParams.get('keys')
    if (keys) return noStore({ keys: await pubkeys(keys.split(',').map(p => { const [u, fp] = p.split(':'); return { user: Number(u), fp } })) })
    return noStore({ users: await searchUsers(me.id, url.searchParams.get('q') ?? '') })
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

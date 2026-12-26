import { get } from '@vercel/blob'
import { fail, fileFor, msgUser } from '@/lib/messages/server'

// An encrypted file, for people in its chat only. The browser decrypts it with the key from the message.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const me = await msgUser()
    const file = await fileFor(me.id, (await params).id)
    const res = await get(file.pathname, { access: 'private', useCache: false })
    if (!res || !res.stream) return new Response('Not found', { status: 404 })
    return new Response(res.stream, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'attachment' } })
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

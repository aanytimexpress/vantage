import { get } from '@vercel/blob'
import { readBody } from '@/lib/auth-route'
import { fail, fileFor, linkFile, msgUser, noStore } from '@/lib/messages/server'

// An encrypted file, for people in its chat only. The browser decrypts it with the key from the message.
// Files on R2 come back as a short-lived signed address ({ url }) so the download goes straight from R2.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const me = await msgUser()
    const file = await fileFor(me.id, (await params).id)
    if (file.storage === 'r2') {
      const { downloadUrl } = await import('@/lib/messages/r2')
      return noStore({ url: await downloadUrl(file.pathname) })
    }
    const res = await get(file.pathname, { access: 'private', useCache: false })
    if (!res || !res.stream) return new Response('Not found', { status: 404 })
    return new Response(res.stream, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'attachment' } })
  } catch (error) { return fail(error) }
}
// Forwarding: { convId } lets the people of that chat open this file too.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const me = await msgUser()
    await linkFile(me.id, (await params).id, (await readBody(request)).convId)
    return noStore({ ok: true })
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

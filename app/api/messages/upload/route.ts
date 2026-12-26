import { NextResponse } from 'next/server'
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { canUpload, fail, MAX_FILE, msgUser, registerFile, validId } from '@/lib/messages/server'

// Files go straight from the browser to private Blob storage, already encrypted (the server only ever sees
// ciphertext and its size). This route hands out a short upload token for one chat, then (?register) records the file.
export async function POST(request: Request) {
  try {
    const me = await msgUser()
    const url = new URL(request.url)
    const body = await request.json().catch(() => ({})) as Record<string, unknown>
    if (url.searchParams.has('register')) return NextResponse.json(await registerFile(me.id, body))
    const result = await handleUpload({
      body: body as unknown as HandleUploadBody,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const convId = clientPayload ?? ''
        if (!validId(convId) || !pathname.startsWith(`msg/${convId}/`) || !/^msg\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.bin$/.test(pathname)) throw new Error('bad path')
        await canUpload(me.id, convId)
        return { allowedContentTypes: ['application/octet-stream'], maximumSizeInBytes: MAX_FILE + 64, addRandomSuffix: true, validUntil: Date.now() + 10 * 60_000 }
      },
    })
    return NextResponse.json(result)
  } catch (error) { return fail(error) }
}
export const dynamic = 'force-dynamic'

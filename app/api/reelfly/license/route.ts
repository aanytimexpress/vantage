import { json, cors, licenseFor, validIid } from '@/lib/reelfly'
export const dynamic = 'force-dynamic'
export async function OPTIONS() { return new Response(null, { headers: cors }) }
// The extension asks: is this install premium? Answers with a signed license it can verify offline.
export async function GET(request: Request) {
  const iid = new URL(request.url).searchParams.get('iid')
  if (!validIid(iid)) return json({ error: 'Bad request.' }, 400)
  try {
    const token = await licenseFor(iid)
    return json({ premium: !!token, token })
  } catch (e) { console.error('reelfly license check failed', e); return json({ error: 'Try again later.' }, 500) }
}

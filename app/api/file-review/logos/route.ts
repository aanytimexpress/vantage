import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/session'
import { askVision, getAiSettings, targets } from '@/lib/ai'
import { canUse, getReviewSettings } from '@/lib/file-review/server'

// Finds logos of real brands on a small copy of a page or preview, with the AI provider set up in AI settings.
const SYSTEM = 'You review stock design templates for trademark problems. Answer with JSON only.'
const PROMPT = `Find every logo, wordmark, app icon, store badge or trademark of a REAL, existing company, product, platform, sports body or character in this image (for example social network icons, app store badges, car or fashion brand logos, device brand names).
Do NOT report made-up placeholder logos ("Your Logo", "Logo Here", "Brand Name", "Company"), generic icons (phone, mail, location, arrows), or plain decorative shapes.
Return {"logos":[{"name":"brand","box":[ymin,xmin,ymax,xmax]}]} with box values from 0 to 1000 relative to the image size. Return {"logos":[]} when there are none.`

export async function POST(request: Request) {
  const me = await currentUser().catch(() => null)
  if (!canUse(me, await getReviewSettings())) return NextResponse.json({ error: 'Not available.' }, { status: 403 })
  const body = await request.json().catch(() => ({})) as { image?: string }
  const image = typeof body.image === 'string' ? body.image : ''
  if (!image || image.length > 3_000_000) return NextResponse.json({ error: 'No image.' }, { status: 400 })
  const s = await getAiSettings()
  const list = targets(s)
  if (!list.length) return NextResponse.json({ unavailable: 'AI is not set up in AI settings.' })
  for (const t of list) {
    try {
      const { text } = await askVision(s, t, SYSTEM, PROMPT, image, 'image/jpeg', 40_000)
      const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as { logos?: { name?: string; box?: number[] }[] }
      const logos = (json.logos ?? []).filter(l => typeof l.name === 'string' && Array.isArray(l.box) && l.box.length === 4 && l.box.every(n => typeof n === 'number'))
        .slice(0, 20).map(l => {
          const [y0, x0, y1, x1] = l.box!.map(n => Math.max(0, Math.min(1000, n)) / 1000)
          return { name: l.name!.slice(0, 60), box: { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) } }
        })
      return NextResponse.json({ logos })
    } catch (error) { console.error('Logo check failed with', t.provider, error) }
  }
  return NextResponse.json({ unavailable: 'The AI provider did not answer.' })
}
export const dynamic = 'force-dynamic'
export const maxDuration = 60

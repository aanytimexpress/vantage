import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/session'
import { askVision, getAiSettings, targets } from '@/lib/ai'
import { canUse, getReviewSettings } from '@/lib/file-review/server'
import { brandList } from '@/lib/file-review/brands'

// Finds logos of real brands on a small copy of a page or preview, with the AI provider set up in AI settings.
const SYSTEM = 'You review stock design templates for trademark problems. Answer with JSON only.'
// The IP brand list goes into the prompt as reminders by category (a sample of each category, every landmark and
// every name the super admin added); the AI is told to report any real brand, listed or not.
function prompt(extra: string[], off: string[]) {
  const list = brandList(extra, off)
  const groups = new Map<string, string[]>()
  for (const b of list) groups.set(b.category, [...(groups.get(b.category) ?? []), b.name])
  const lines = [...groups].map(([c, names]) => `- ${c}: ${(c.startsWith('Landmarks') || c === 'Added by you' ? names : names.slice(0, 40)).join(', ')}`)
  return `Find every logo, wordmark, emblem, app icon, store badge, mascot, cartoon or game character, trademark sign (TM, R) or restricted landmark of a REAL, existing company, product, platform, sports body, event or franchise in this image. Look at small details too: icons in footers, badges, labels on products in photos, prints on clothes, screens of devices, signs in photos.
Examples to look out for, by category (report real brands that are not on this list too):
${lines.join('\n')}
Landmarks count only when the building or place itself is clearly shown.
Do NOT report made-up placeholder logos ("Your Logo", "Logo Here", "Brand Name", "Company"), generic icons (phone, mail, location, arrows, cart, generic social bubbles without a brand shape), or plain decorative shapes.
Return {"logos":[{"name":"brand","kind":"logo|character|landmark|trademark","box":[ymin,xmin,ymax,xmax]}]} with box values from 0 to 1000 relative to the image size. Return {"logos":[]} when there are none.`
}

export async function POST(request: Request) {
  const me = await currentUser().catch(() => null)
  const settings = await getReviewSettings()
  if (!(await canUse(me, settings))) return NextResponse.json({ error: 'Not available.' }, { status: 403 })
  const body = await request.json().catch(() => ({})) as { image?: string }
  const image = typeof body.image === 'string' ? body.image : ''
  if (!image || image.length > 3_000_000) return NextResponse.json({ error: 'No image.' }, { status: 400 })
  const s = await getAiSettings()
  const list = targets(s)
  if (!list.length) return NextResponse.json({ unavailable: 'AI is not set up in AI settings.' })
  for (const t of list) {
    try {
      const { text } = await askVision(s, t, SYSTEM, prompt(settings.brands, settings.brandsOff), image, 'image/jpeg', 40_000)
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

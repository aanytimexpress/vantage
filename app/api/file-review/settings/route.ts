import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/session'
import { logActivity } from '@/lib/extras'
import { canUse, getReviewSettings, saveReviewSettings } from '@/lib/file-review/server'
import { key } from '@/lib/file-review/fonts'

// File review settings. Anyone may ask whether they can use the section; only those who can use it get the lists;
// only the super admin can change them.
export async function GET() {
  const me = await currentUser().catch(() => null)
  const s = await getReviewSettings()
  const ok = await canUse(me, s)
  return NextResponse.json({ canUse: ok, isSuper: me?.role === 'super_admin', signedIn: !!me, me: me?.id ?? 0, settings: ok ? (me?.role === 'super_admin' ? s : { ...s, members: [] }) : { usable: s.usable } })
}

type Body = { members?: string[]; usable?: boolean; brands?: string[]; brandsOff?: string[]; words?: string[]; addWord?: string; font?: { name: string; adobe: boolean | null } }
export async function PUT(request: Request) {
  const me = await currentUser().catch(() => null)
  if (me?.role !== 'super_admin') return NextResponse.json({ error: 'Only the super admin can change this.' }, { status: 403 })
  const body = await request.json().catch(() => ({})) as Body
  const now = await getReviewSettings()
  const change: Parameters<typeof saveReviewSettings>[0] = {}
  if (typeof body.usable === 'boolean') change.usable = body.usable
  if (Array.isArray(body.brands)) change.brands = body.brands
  if (Array.isArray(body.members)) change.members = body.members
  if (Array.isArray(body.brandsOff)) change.brandsOff = body.brandsOff
  if (Array.isArray(body.words)) change.words = body.words
  if (typeof body.addWord === 'string' && body.addWord.trim()) change.words = [...now.words, body.addWord.trim().toLowerCase()]
  if (body.font && typeof body.font.name === 'string') {
    const k = key(body.font.name)
    const adobe = now.adobe.filter(a => a !== k), notAdobe = now.notAdobe.filter(a => a !== k)
    if (body.font.adobe === true) adobe.push(k)
    if (body.font.adobe === false) notAdobe.push(k)
    change.adobe = adobe; change.notAdobe = notAdobe
  }
  try {
    const saved = await saveReviewSettings(change)
    if (typeof body.usable === 'boolean') await logActivity(me, body.usable ? 'Opened File review to all signed-in accounts' : 'Made File review super admin only')
    return NextResponse.json({ settings: saved })
  } catch (error) {
    console.error('Saving file review settings failed', error)
    return NextResponse.json({ error: 'The settings couldn’t be saved.' }, { status: 500 })
  }
}
export const dynamic = 'force-dynamic'

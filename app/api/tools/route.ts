import { NextResponse } from 'next/server'
import { finderAccess, finderSettings } from '@/lib/adobe-finder'
import { currentUser } from '@/lib/session'
import { getTools } from '@/lib/tool-store'
import { CATEGORIES, canSee, type Tool } from '@/lib/tools'

// Not in the registry on purpose: only the people who may open it get to see that it exists.
const FINDER: Tool = { id: 'approved-finder', name: 'Approved Finder', description: 'Drop your thumbnails, see which are approved on Adobe Stock, and copy them for the sheet.', category: 'stock', icon: 'BadgeCheck', route: '/approved', status: 'active', access: 'user', version: '1.0', createdAt: '2026-12-24', updatedAt: '2026-12-24' }

// Public: the tools this visitor may see, for the menu and the tools page.
export async function GET() {
  const me = await currentUser().catch(() => null)
  const tools = (await getTools()).filter(tool => canSee(tool, me?.role ?? null))
  if (me && await finderSettings().then(s => finderAccess(me, s)).catch(() => false)) tools.push(FINDER)
  return NextResponse.json({ categories: CATEGORIES, tools, signedIn: Boolean(me), role: me?.role ?? null })
}
export const dynamic = 'force-dynamic'

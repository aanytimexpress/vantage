import { batchAccessFor, canUseBatch, type BatchAccess } from '@/lib/batch-access'
import { currentUser } from '@/lib/session'
import BatchTool from './BatchTool'
import ToolVideo from '@/components/ToolVideo'
import './batch.css'

export const dynamic = 'force-dynamic'

// Batch: everyone sees the whole Adobe Stock Template CSV tool. Admins and accounts the super admin
// approved can use it; everyone else gets it locked, with a bar to sign in or ask for access with
// their name and email (lib/batch-access.ts).
export default async function BatchPage() {
  const me = await currentUser().catch(() => null)
  const access: BatchAccess = me ? await batchAccessFor(me).catch(() => 'none' as const) : 'none'
  return <>
    <BatchTool locked={!canUseBatch(access)} gate={{ signedIn: Boolean(me), access, user: me ? { name: me.name, email: me.email } : undefined }} />
    <section className="site-prose batch-video" aria-label="Video guide"><ToolVideo id="batch" /></section>
  </>
}

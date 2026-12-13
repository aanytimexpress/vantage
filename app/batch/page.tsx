import { batchAccessFor, canUseBatch, type BatchAccess } from '@/lib/batch-access'
import { currentUser } from '@/lib/session'
import BatchGate from './BatchGate'
import BatchTool from './BatchTool'
import './batch.css'

export const dynamic = 'force-dynamic'

// Batch: everyone can see this page. Admins and accounts the super admin approved get the Adobe
// Stock Template CSV tool here; signed-up accounts without access can ask for it with their name
// and email (lib/batch-access.ts), and signed-out visitors are asked to sign in first.
export default async function BatchPage() {
  const me = await currentUser().catch(() => null)
  const access: BatchAccess = me ? await batchAccessFor(me).catch(() => 'none' as const) : 'none'
  if (canUseBatch(access)) return <BatchTool />
  return <main className="batch-page">
    <BatchGate initial={{ signedIn: Boolean(me), access, user: me ? { name: me.name, email: me.email } : undefined }} />
  </main>
}

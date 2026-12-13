import { sql } from './db'
import type { User } from './users'

// Who may use the Batch tool (Adobe Stock Template CSV, /batch). Everyone can see it; a signed-up
// account asks for access with a name and email, and the super admin approves or turns it down.
// Admins always have access. One row per account.
export type BatchStatus = 'pending' | 'approved' | 'rejected'
export type BatchRequest = {
  userId: number; name: string; email: string; status: BatchStatus
  accountName: string; accountEmail: string
  requestedAt: string; decidedAt: string | null; decidedBy: string | null
}
export type BatchAccess = 'admin' | BatchStatus | 'none'

let ready: Promise<unknown> | null = null
export async function ensureBatchTable() {
  ready ??= sql()`CREATE TABLE IF NOT EXISTS batch_access (
    user_id int PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
    name text NOT NULL,
    email text NOT NULL,
    status text NOT NULL DEFAULT 'pending',
    requested_at timestamptz NOT NULL DEFAULT now(),
    decided_at timestamptz,
    decided_by text
  )`.catch(error => { ready = null; throw error })
  await ready
}

const iso = (value: unknown) => value ? new Date(value as string).toISOString() : null
const toRequest = (row: Record<string, unknown>): BatchRequest => ({
  userId: row.user_id as number, name: row.name as string, email: row.email as string, status: row.status as BatchStatus,
  accountName: (row.account_name as string) ?? '', accountEmail: (row.account_email as string) ?? '',
  requestedAt: iso(row.requested_at)!, decidedAt: iso(row.decided_at), decidedBy: (row.decided_by as string) ?? null,
})

export const isAdminRole = (role?: string | null) => role === 'admin' || role === 'super_admin'

export async function batchStatusFor(userId: number): Promise<BatchStatus | null> {
  await ensureBatchTable()
  const rows = await sql()`SELECT status FROM batch_access WHERE user_id = ${userId}`
  return (rows[0]?.status as BatchStatus) ?? null
}

export async function batchAccessFor(user: Pick<User, 'id' | 'role'> | null): Promise<BatchAccess> {
  if (!user) return 'none'
  if (isAdminRole(user.role)) return 'admin'
  return (await batchStatusFor(user.id)) ?? 'none'
}

export const canUseBatch = (access: BatchAccess) => access === 'admin' || access === 'approved'

// A new request, or asking again after being turned down. An approved account stays approved.
export async function requestBatchAccess(userId: number, name: string, email: string) {
  await ensureBatchTable()
  await sql()`
    INSERT INTO batch_access (user_id, name, email, status, requested_at)
    VALUES (${userId}, ${name}, ${email}, 'pending', now())
    ON CONFLICT (user_id) DO UPDATE
      SET name = EXCLUDED.name, email = EXCLUDED.email, requested_at = now(),
          status = CASE WHEN batch_access.status = 'approved' THEN 'approved' ELSE 'pending' END,
          decided_at = CASE WHEN batch_access.status = 'approved' THEN batch_access.decided_at ELSE NULL END,
          decided_by = CASE WHEN batch_access.status = 'approved' THEN batch_access.decided_by ELSE NULL END`
}

export async function listBatchRequests(): Promise<BatchRequest[]> {
  await ensureBatchTable()
  const rows = await sql()`
    SELECT b.*, u.name AS account_name, u.email AS account_email
    FROM batch_access b JOIN app_users u ON u.id = b.user_id
    ORDER BY CASE b.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, b.requested_at DESC`
  return rows.map(toRequest)
}

export async function decideBatch(userId: number, status: BatchStatus, by: string) {
  await ensureBatchTable()
  const rows = await sql()`UPDATE batch_access SET status = ${status}, decided_at = now(), decided_by = ${by} WHERE user_id = ${userId} RETURNING user_id`
  return rows.length > 0
}

// The super admin gives access straight away to an account that has already signed up.
export async function grantBatch(user: Pick<User, 'id' | 'name' | 'email'>, by: string) {
  await ensureBatchTable()
  await sql()`
    INSERT INTO batch_access (user_id, name, email, status, requested_at, decided_at, decided_by)
    VALUES (${user.id}, ${user.name}, ${user.email}, 'approved', now(), now(), ${by})
    ON CONFLICT (user_id) DO UPDATE SET status = 'approved', decided_at = now(), decided_by = ${by}`
}

export async function removeBatch(userId: number) {
  await ensureBatchTable()
  await sql()`DELETE FROM batch_access WHERE user_id = ${userId}`
}

'use client'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { Crown } from '@/components/icons/Crown'

// A "ReelFly Premium" shortcut on every admin page, with the number of payments waiting. Only the super admin sees it.
export default function ReelFlyAdminLink() {
  const path = usePathname()
  const [pending, setPending] = useState<number | null>(null)
  useEffect(() => {
    let stop = false
    const load = () => fetch('/api/reelfly/admin?summary=1', { cache: 'no-store' }).then((r) => r.ok ? r.json() : null).then((d) => { if (!stop && d) setPending(d.pending ?? 0) }).catch(() => {})
    load(); const t = setInterval(load, 30000)
    return () => { stop = true; clearInterval(t) }
  }, [])
  if (pending === null || path?.startsWith('/admin/reelfly')) return null
  return <Link href="/admin/reelfly" className="rf-admin-fab" title="Manage ReelFly Premium payments and users">
    <Crown size={16} aria-hidden="true" /><span>ReelFly Premium</span>{pending > 0 && <b>{pending}</b>}
  </Link>
}

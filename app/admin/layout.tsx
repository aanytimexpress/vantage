import type { Metadata } from 'next'
import AdminShell from '@/components/admin/AdminShell'
import ReelFlyAdminLink from '@/components/ReelFlyAdminLink'
import '../reelfly/reelfly.css'

export const metadata: Metadata = { title: 'Admin', robots: { index: false } }

// Every /admin page sits in the admin sidebar frame (admins only; others just see the page's own message).
export default function Layout({ children }: { children: React.ReactNode }) {
  return <><AdminShell>{children}</AdminShell><ReelFlyAdminLink /></>
}

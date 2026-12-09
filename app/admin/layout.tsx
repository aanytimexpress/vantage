import type { Metadata } from 'next'
import ReelFlyAdminLink from '@/components/ReelFlyAdminLink'
import '../reelfly/reelfly.css'

export const metadata: Metadata = { title: 'Admin', robots: { index: false } }

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}<ReelFlyAdminLink /></>
}

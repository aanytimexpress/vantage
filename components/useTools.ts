'use client'
import { useEffect, useState } from 'react'
import type { Category, Tool } from '@/lib/tools'

type Data = { categories: Category[]; tools: Tool[]; signedIn: boolean; role: string | null }
let cache: Promise<Data> | null = null
// Shared by the menu and pages, so the registry is fetched once per page load.
export function useTools() {
  const [data, setData] = useState<Data | null>(null)
  useEffect(() => {
    // Visitors only see tools they can use; "coming soon" and paused tools stay visible to admins.
    cache ??= fetch('/api/tools').then(r => r.json()).then((d: Data) => {
      const admin = d.role === 'admin' || d.role === 'super_admin'
      return admin ? d : { ...d, tools: d.tools.filter(t => t.status === 'active') }
    }).catch(() => ({ categories: [], tools: [], signedIn: false, role: null }))
    cache.then(setData)
  }, [])
  return data
}

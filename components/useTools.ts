'use client'
import { useEffect, useState } from 'react'
import type { Category, Tool } from '@/lib/tools'

export type ToolsData = { categories: Category[]; tools: Tool[]; signedIn: boolean; role: string | null }
let cache: Promise<ToolsData> | null = null
// Shared by the menu and pages, so the registry is fetched once per page load.
// Pages rendered on the server can pass the public list as `initial`, so the first HTML already
// holds the tools (search engines and the AdSense review read that HTML).
export function useTools(initial?: ToolsData | null) {
  const [data, setData] = useState<ToolsData | null>(initial ?? null)
  useEffect(() => {
    // Visitors only see tools they can use; "coming soon" and paused tools stay visible to admins.
    cache ??= fetch('/api/tools').then(r => r.json()).then((d: ToolsData) => {
      const admin = d.role === 'admin' || d.role === 'super_admin'
      return admin ? d : { ...d, tools: d.tools.filter(t => t.status === 'active') }
    }).catch(() => ({ categories: [], tools: [], signedIn: false, role: null }))
    cache.then(setData)
  }, [])
  return data
}

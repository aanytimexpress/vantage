import { getTools } from './tool-store'
import { CATEGORIES, canSee } from './tools'
import type { ToolsData } from '@/components/useTools'

// The tool list a signed-out visitor sees, for pages rendered on the server.
export async function publicTools(): Promise<ToolsData> {
  const tools = await getTools().catch(() => [])
  return { categories: CATEGORIES, tools: tools.filter(t => canSee(t, null) && t.status === 'active'), signedIn: false, role: null }
}

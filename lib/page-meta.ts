import type { Metadata } from 'next'
import { TOOLS } from './tools'

// Page titles and descriptions for the browser tab, search engines and link previews.
// Tool pages take their name and description from the tool registry.
export function toolMeta(id: string): Metadata {
  const tool = TOOLS.find(t => t.id === id)
  return tool ? { title: tool.name, description: tool.description } : {}
}

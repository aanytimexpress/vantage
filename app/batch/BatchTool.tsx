'use client'

import { useEffect, useState } from 'react'
import TemplateCsvTool from './TemplateCsvTool'

// The tool's styles have a light and a dark set; follow the site's theme toggle.
export default function BatchTool() {
  const [dark, setDark] = useState(true)
  useEffect(() => {
    const root = document.documentElement
    const read = () => setDark(root.dataset.theme !== 'light')
    read()
    const watch = new MutationObserver(read)
    watch.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    return () => watch.disconnect()
  }, [])
  return <div className="batch-tool" data-theme={dark ? 'dark' : undefined}><TemplateCsvTool /></div>
}

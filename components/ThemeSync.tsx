'use client'

import { useEffect } from 'react'

// The saved light/dark choice is applied by a tiny script in <head> before the page paints. If React has to
// rebuild the page in the browser (after a hydration error), that attribute can be lost, and the page would
// fall back to dark. This puts the saved choice back after every client render of the layout.
export default function ThemeSync() {
  useEffect(() => {
    const apply = () => {
      try {
        const light = localStorage.getItem('jb-theme') === 'light'
        if (light && document.documentElement.dataset.theme !== 'light') document.documentElement.dataset.theme = 'light'
      } catch { /* storage blocked: stay dark */ }
    }
    apply()
    window.addEventListener('storage', apply)
    return () => window.removeEventListener('storage', apply)
  })
  return null
}

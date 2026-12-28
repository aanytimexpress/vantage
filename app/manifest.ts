import type { MetadataRoute } from 'next'

// Makes bappi.online installable as an app (PC: Chrome/Edge "Install", phone: "Add to Home screen", and the Android
// APK, a Trusted Web Activity that opens this same site). "standalone" = its own window, no address bar or tabs.
// Served at /manifest.webmanifest (has an extension, so proxy.ts lets everyone fetch it).
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'BAPPI',
    short_name: 'BAPPI',
    description: 'BAPPI: ALPHA 12 chat, Adobe Stock metadata, Batch, Team hours and free design tools.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'any',
    background_color: '#020330',
    theme_color: '#1e1f22',
    lang: 'en',
    dir: 'ltr',
    categories: ['productivity', 'design', 'utilities'],
    prefer_related_applications: false,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    // Right-click the app icon (PC taskbar / long-press on the phone) to jump straight in.
    shortcuts: [
      { name: 'ALPHA 12', short_name: 'ALPHA 12', url: '/messages', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }] },
      { name: 'Metadata', short_name: 'Metadata', url: '/metadata', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }] },
      { name: 'Batch', short_name: 'Batch', url: '/batch', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }] },
      { name: 'Team hours', short_name: 'Team hours', url: '/work-hours', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }] },
    ],
  }
}

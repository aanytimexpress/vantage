import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Bricolage_Grotesque, Figtree } from 'next/font/google'
import './globals.css'
import './extra.css'
import './brand.css'
import './platform.css'
import './polish.css'
import './site.css'
import './theme-aurora.css'
import './header.css'
import './app-mode.css'
import { getSite } from '@/lib/site'
import GlobalNav from '@/components/GlobalNav'
import { VisitBeacon } from '@/components/VisitCounter'
import CommandPalette from '@/components/CommandPalette'
import ThemeSync from '@/components/ThemeSync'
import SiteFooter from '@/components/SiteFooter'
import UpdatePopup from '@/components/UpdatePopup'
import AdSenseScript from '@/components/AdSenseScript'
import MessagesDock from '@/components/MessagesDock'
import NotInEmbed from '@/components/NotInEmbed'
import PushPrompt from '@/components/PushPrompt'
import AppShell from '@/components/AppShell'

const bricolage = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-bricolage', display: 'swap' })
const figtree = Figtree({ subsets: ['latin'], variable: '--font-figtree', display: 'swap' })

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite()
  void site
  const description = 'Free design tools that run in your browser: image converters, Adobe Stock metadata, color and type helpers, and practical guides for designers.'
  return {
    metadataBase: new URL('https://bappi.online'),
    title: { default: 'BAPPI – Free design tools and guides for designers', template: '%s | BAPPI' },
    description,
    // Each page points to its own clean URL (no ?utm or other query), so Google stops treating variants as duplicates.
    alternates: { canonical: './' },
    icons: { icon: [{ url: '/favicon-48.png', sizes: '48x48', type: 'image/png' }, { url: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { url: '/icon-512.png', sizes: '512x512', type: 'image/png' }], apple: [{ url: '/apple-icon.png', sizes: '180x180' }] },
    openGraph: { type: 'website', siteName: 'BAPPI', title: 'BAPPI – Free design tools and guides for designers', description, url: 'https://bappi.online' },
    twitter: { card: 'summary_large_image' },
    // Installed on an iPhone/iPad home screen: opens full screen like an app (the manifest does this everywhere else)
    appleWebApp: { capable: true, title: 'BAPPI', statusBarStyle: 'black' },
  }
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#1e1f22',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${bricolage.variable} ${figtree.variable}`} suppressHydrationWarning>
      <head>
        {/* Before the first paint: light theme, and the installed-app look (PC/phone install, Android APK: no ads inside the app,
            a short splash on the first open of a session, no accidental zoom). See public/boot.js. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/boot.js" />
        {/* Google AdSense (site verification and ads), left off the encrypted Messages page */}
        <AdSenseScript />
      </head>
      <body className="antialiased">
        <NotInEmbed>
          <GlobalNav />
          <CommandPalette />
          <VisitBeacon />
        </NotInEmbed>
        <ThemeSync />
        <NotInEmbed><UpdatePopup /></NotInEmbed>
        {children}
        <NotInEmbed>
          <SiteFooter />
          <MessagesDock />
          <PushPrompt />
          <AppShell />
        </NotInEmbed>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}

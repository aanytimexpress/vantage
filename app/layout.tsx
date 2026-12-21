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
import { getSite } from '@/lib/site'
import GlobalNav from '@/components/GlobalNav'
import { VisitBeacon } from '@/components/VisitCounter'
import CommandPalette from '@/components/CommandPalette'
import ThemeSync from '@/components/ThemeSync'
import SiteFooter from '@/components/SiteFooter'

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
    icons: { icon: [{ url: '/icon.svg', type: 'image/svg+xml' }] },
    openGraph: { type: 'website', siteName: 'BAPPI', title: 'BAPPI – Free design tools and guides for designers', description, url: 'https://bappi.online' },
    twitter: { card: 'summary_large_image' },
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
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('jb-theme')==='light')document.documentElement.dataset.theme='light'}catch(e){}" }} />
        {/* Google AdSense (site verification and ads) */}
        <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4909809298660485" crossOrigin="anonymous" />
      </head>
      <body className="antialiased">
        <GlobalNav />
        <CommandPalette />
        <VisitBeacon />
        <ThemeSync />
        {children}
        <SiteFooter />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}

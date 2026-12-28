import type { MetadataRoute } from 'next'

// Crawlers (Google and the AdSense review included) may read the public site.
// Account, admin and API addresses are left out. The sign-in page says noindex itself, and Google can only obey that
// when it may read the page.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/profile', '/my-hours', '/work-hours', '/dashboard', '/reelfly/admin'] }],
    sitemap: 'https://bappi.online/sitemap.xml',
    host: 'https://bappi.online',
  }
}

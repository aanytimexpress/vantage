// Template Studio (cm-factory, its own Vercel project in Singapore) at a hidden path of this site. A rewrite runs at
// the edge nearest the visitor, so studio pages, files and data go straight there; the studio checks the PIN pass itself.
const CHAT_ORIGIN = (process.env.NEXT_PUBLIC_CHAT_ORIGIN || '').replace(/\/+$/, '')
const STUDIO_BASE = process.env.STUDIO_BASE || '/studio-124a1a2af74e'
const STUDIO_ORIGIN = (process.env.STUDIO_ORIGIN || 'https://cm-factory-shahadat-hossains-projects-7d622de1.vercel.app').replace(/\/+$/, '')

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  // The source zip made by scripts/pack-source.mjs goes along with the backup route only.
  outputFileTracingIncludes: { '/api/admin/backup': ['./.site-code/**'] },
  images: {
    unoptimized: true,
  },
  // The Template CSV tool used to live in its own project at this address; it is now /batch.
  async rewrites() {
    return {
      beforeFiles: [
        { source: STUDIO_BASE, destination: `${STUDIO_ORIGIN}${STUDIO_BASE}` },
        { source: `${STUDIO_BASE}/:path*`, destination: `${STUDIO_ORIGIN}${STUDIO_BASE}/:path*` },
      ],
    }
  },
  // Messages holds decrypted chats in the page: only this site's own scripts may run there, nothing may frame it,
  // and no address or referrer leaks out. Uploads go to Vercel Blob (already encrypted).
  async headers() {
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' blob: data: https:",
      "font-src 'self' data:",
      "media-src 'self' blob:",
      "connect-src 'self' wss://*.supabase.co https://vercel.com https://*.blob.vercel-storage.com https://*.r2.cloudflarestorage.com",
      "worker-src 'self' blob:",
      "object-src 'none'",
      // with ALPHA 12 on its own address, /messages shows the chat in a frame from there
      `frame-src ${CHAT_ORIGIN || "'none'"}`,
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
    const common = [
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), display-capture=(self), geolocation=()' },
    ]
    // Every page: nobody else may put this site in a frame (clickjacking on the admin panel), browsers keep to HTTPS,
    // and no full address leaks to other sites. The Messages pages below tighten this further.
    const everywhere = [
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
    ]
    return [{ source: '/((?!messages/embed).*)', headers: everywhere }, {
      source: '/messages',
      headers: [{ key: 'Content-Security-Policy', value: csp }, { key: 'X-Frame-Options', value: 'DENY' }, ...common],
    }, {
      // the chat popup on every page frames this one (also from chat.bappi.online), so only bappi.online may frame it
      source: '/messages/embed',
      headers: [{ key: 'Content-Security-Policy', value: csp.replace("frame-ancestors 'none'", "frame-ancestors 'self' https://bappi.online https://www.bappi.online") }, ...common, { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }],
    }]
  },
  async redirects() {
    return [
      { source: '/tools/adobe-stock-template-csv/:path*', destination: '/batch', permanent: false },
      // Portfolio was removed.
      { source: '/portfolio', destination: '/', permanent: false },
      // Color Tools was removed.
      { source: '/tools/color-tools', destination: '/tools', permanent: false },
      // The metadata generator has a short address now; links to the long one keep working.
      { source: '/tools/adobe-stock-metadata-generator', destination: '/metadata', permanent: true },
    ]
  },
}

export default nextConfig

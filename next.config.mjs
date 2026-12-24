// Template Studio (cm-factory, its own Vercel project in Singapore) at a hidden path of this site. A rewrite runs at
// the edge nearest the visitor, so studio pages, files and data go straight there; the studio checks the PIN pass itself.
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
  async redirects() {
    return [
      { source: '/tools/adobe-stock-template-csv/:path*', destination: '/batch', permanent: false },
      // Portfolio is switched off for now. To bring it back: delete this line and restore the links (menu, footer, about, sitemap).
      { source: '/portfolio', destination: '/', permanent: false },
      // Color Tools was removed.
      { source: '/tools/color-tools', destination: '/tools', permanent: false },
      // The metadata generator has a short address now; links to the long one keep working.
      { source: '/tools/adobe-stock-metadata-generator', destination: '/metadata', permanent: true },
    ]
  },
}

export default nextConfig

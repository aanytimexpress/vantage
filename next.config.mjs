// The Batch tool (Adobe Stock Template CSV) is its own Vercel project, bappi-template-csv, built
// with basePath /tools/adobe-stock-template-csv. bappi.online serves it from that path here, so
// proxy.ts runs first and only lets in admins and approved accounts (see lib/batch-access.ts).
const BATCH_ORIGIN = 'https://bappi-template-csv-shahadat-hossains-projects-7d622de1.vercel.app'

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/tools/adobe-stock-template-csv', destination: `${BATCH_ORIGIN}/tools/adobe-stock-template-csv` },
        { source: '/tools/adobe-stock-template-csv/:path*', destination: `${BATCH_ORIGIN}/tools/adobe-stock-template-csv/:path*` },
      ],
    }
  },
}

export default nextConfig

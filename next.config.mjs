/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  // The Template CSV tool used to live in its own project at this address; it is now /batch.
  async redirects() {
    return [{ source: '/tools/adobe-stock-template-csv/:path*', destination: '/batch', permanent: false }]
  },
}

export default nextConfig

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['three'],
  // Mode API (NEXT_PUBLIC_USE_API=true): /api/* diteruskan ke backend Express agar cookie sesi tetap di domain FE.
  async rewrites() {
    const backend = process.env.BACKEND_URL
    return backend ? [{ source: '/api/:path*', destination: `${backend.replace(/\/$/, '')}/api/:path*` }] : []
  },
  // URL lama panel owner dipindah ke panel admin (menu khusus owner).
  async redirects() {
    return [
      { source: '/owner/dashboard', destination: '/admin/dashboard', permanent: true },
      { source: '/owner/keuangan', destination: '/admin/keuangan', permanent: true },
      { source: '/owner/laporan', destination: '/admin/laporan', permanent: true },
      { source: '/owner/rekap-penjualan', destination: '/admin/rekap-penjualan', permanent: true },
      { source: '/owner/admin', destination: '/admin/akun-admin', permanent: true },
    ]
  },
}
export default nextConfig

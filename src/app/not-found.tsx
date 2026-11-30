import Link from 'next/link'
import PublicLayout from '@/components/layout/PublicLayout'

export default function NotFound() {
  return (
    <PublicLayout>
      <section className="mx-auto max-w-3xl px-5 py-24">
        <h1 className="text-3xl font-bold">Halaman tidak ditemukan</h1>
        <Link href="/" className="btn btn-primary mt-6">Kembali ke beranda</Link>
      </section>
    </PublicLayout>
  )
}

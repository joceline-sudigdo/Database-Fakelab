'use client'
import Link from 'next/link'
import { ArrowRight, TriangleAlert } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import PageTitle, { CardTitle } from '@/components/dashboard/PageTitle'
import StatCard from '@/components/dashboard/StatCard'
import { useAsync } from '@/hooks/useAsync'
import { dashboardService } from '@/services/dashboard.service'
import { useAuthStore } from '@/stores/authStore'
import OwnerSummary from '@/views/owner/OwnerDashboard'

export default function AdminDashboard() {
  const user = useAuthStore((s) => s.user)
  const owner = user?.role === 'owner'
  const { data, loading, error, reload } = useAsync(() => dashboardService.admin(), [])
  return (
    <div className="space-y-8">
      <PageTitle eyebrow="Operasional toko" title="Dashboard"
        sub={owner ? 'Ringkasan keuangan dan pesanan toko dalam satu layar.' : `Selamat datang, ${user?.nama ?? 'Admin'}!`} />
      {owner && <OwnerSummary />}
      <AsyncState loading={loading} error={error} onRetry={reload} empty={!data}>
        {data && (<>
          <section className="space-y-4">
            <h2 className="section-title">Operasional</h2>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <StatCard highlight={!owner} label="Menunggu konfirmasi" value={data.pending} note="Nego" iconTone="amber" />
              <StatCard label="Perlu klarifikasi" value={data.klarifikasi} note="Butuh aksi" iconTone="red" />
              <StatCard label="Menunggu verifikasi bayar" value={data.verifikasi} note="Cek bukti" iconTone="blue" />
              <StatCard label="Sedang diproses" value={data.diproses} note="Workshop" iconTone="blue" />
              <StatCard label="Dikirim / siap diambil" value={data.dikirim} note="Hampir selesai" iconTone="green" />
            </div>
          </section>
          <section className="space-y-4">
            <h2 className="section-title">Peringatan stok rendah</h2>
            {data.stokRendah.length === 0 ? <div className="panel p-5 text-muted-foreground">Semua stok aman.</div> : (
              <div className="panel">
                <CardTitle count={data.stokRendah.length}>Perlu dibeli</CardTitle>
                <ul className="divide-y divide-border border-t border-border">
                  {data.stokRendah.map((p) => {
                    const pct = p.stokMinimum > 0 ? Math.min(100, Math.round((p.stok / p.stokMinimum) * 100)) : 0
                    return (
                      <li key={p.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                        <span className="flex h-10 w-10 items-center justify-center rounded-field bg-primary/10 text-primary"><TriangleAlert className="h-5 w-5" /></span>
                        <span className="min-w-0 flex-1"><span className="block font-semibold">{p.nama}</span>
                          <span className="text-sm text-muted-foreground">Sisa stok di bawah batas minimum</span></span>
                        <span className="w-44">
                          <span className="block text-right font-code text-sm font-bold text-primary">{p.stok} / min {p.stokMinimum}</span>
                          <span className="mt-1.5 block h-1.5 rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} /></span>
                        </span>
                        <Link href="/admin/stok" className="btn btn-outline h-9 px-4 normal-case tracking-normal">Buka stok</Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </section>
          <Link href="/admin/orders" className="btn btn-primary h-12 px-6">Lihat pesanan masuk <ArrowRight className="h-4 w-4" /></Link>
        </>)}
      </AsyncState>
    </div>
  )
}

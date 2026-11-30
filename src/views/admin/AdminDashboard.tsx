'use client'
import Link from 'next/link'
import AsyncState from '@/components/common/AsyncState'
import StatCard from '@/components/dashboard/StatCard'
import { useAsync } from '@/hooks/useAsync'
import { dashboardService } from '@/services/dashboard.service'
import { useAuthStore } from '@/stores/authStore'
import OwnerSummary from '@/views/owner/OwnerDashboard'

export default function AdminDashboard() {
  const owner = useAuthStore((s) => s.user?.role === 'owner')
  const { data, loading, error, reload } = useAsync(() => dashboardService.admin(), [])
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{owner ? 'Dashboard Owner' : 'Dashboard Admin'}</h1>
      {owner && <OwnerSummary />}
      {owner && <h2 className="text-xl font-bold">Operasional</h2>}
      <AsyncState loading={loading} error={error} onRetry={reload} empty={!data}>
        {data && (<>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatCard label="Menunggu konfirmasi" value={data.pending} tone="text-warning" />
            <StatCard label="Perlu klarifikasi" value={data.klarifikasi} tone="text-destructive" />
            <StatCard label="Menunggu verifikasi bayar" value={data.verifikasi} />
            <StatCard label="Sedang diproses" value={data.diproses} />
            <StatCard label="Dikirim / siap diambil" value={data.dikirim} />
          </div>
          <h2 className="text-xl font-bold">Peringatan stok rendah</h2>
          {data.stokRendah.length === 0 ? <p className="text-muted-foreground">Semua stok aman.</p> : (
            <ul className="panel divide-y divide-border">
              {data.stokRendah.map((p) => (
                <li key={p.id} className="flex items-center justify-between p-3 text-sm"><span>{p.nama}</span>
                  <span className="font-mono text-destructive">{p.stok} / min {p.stokMinimum}</span></li>
              ))}
            </ul>
          )}
          <Link href="/admin/orders" className="btn btn-primary">Lihat pesanan masuk</Link>
        </>)}
      </AsyncState>
    </div>
  )
}

'use client'
import { useAuthStore } from '@/stores/authStore'
import AsyncState from '@/components/common/AsyncState'
import { PlainStatCard as StatCard } from '@/components/dashboard/StatCard'
import OrderTable from '@/components/dashboard/OrderTable'
import { useAsync } from '@/hooks/useAsync'
import { dashboardService } from '@/services/dashboard.service'

export default function CustomerDashboard() {
  const user = useAuthStore((s) => s.user)!
  const { data, loading, error, reload } = useAsync(() => dashboardService.customer(user.id), [user.id])
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Halo, {user.nama}</h1>
      <AsyncState loading={loading} error={error} onRetry={reload} empty={!data}>
        {data && (<>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Total pesanan" value={data.total} /><StatCard label="Menunggu konfirmasi" value={data.pending} />
            <StatCard label="Menunggu pembayaran" value={data.menungguBayar} tone="text-primary" /><StatCard label="Diproses" value={data.diproses} />
          </div>
          <h2 className="text-xl font-bold">Pesanan terbaru</h2>
          {data.terbaru.length ? <OrderTable orders={data.terbaru} base="/customer/orders" /> : <p className="text-muted-foreground">Belum ada pesanan.</p>}
        </>)}
      </AsyncState>
    </div>
  )
}

'use client'
import AsyncState from '@/components/common/AsyncState'
import OrderTable from '@/components/dashboard/OrderTable'
import { useAsync } from '@/hooks/useAsync'
import { orderService } from '@/services/order.service'
import { useAuthStore } from '@/stores/authStore'

export default function OrdersListPage({ history }: { history?: boolean }) {
  const user = useAuthStore((s) => s.user)!
  const { data, loading, error, reload } = useAsync(() => orderService.list({ userId: user.id }), [user.id])
  const rows = data?.filter((o) => (history ? ['selesai', 'dibatalkan'].includes(o.status) : !['selesai', 'dibatalkan'].includes(o.status)))
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{history ? 'Riwayat Pembelian' : 'Pesanan Saya'}</h1>
      <AsyncState loading={loading} error={error} onRetry={reload} empty={!rows?.length} emptyText={history ? 'Belum ada pesanan selesai atau dibatalkan.' : 'Tidak ada pesanan aktif.'}>
        {rows && <OrderTable orders={rows} base="/customer/orders" />}
      </AsyncState>
    </div>
  )
}
